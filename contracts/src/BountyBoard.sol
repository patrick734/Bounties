// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title BountyBoard
 * @notice Bounties with the reward held in escrow. A poster describes a task and deposits the reward (HYPE or a
 *         token). Hunters submit a link to their work before the deadline; the poster (or a judge they named) awards
 *         the reward to one or more submissions, in any split. After the deadline the poster can take back whatever
 *         hasn't been awarded.
 *
 *         What keeps posters honest is that everything is on the record: each submission is stored with its time, a
 *         bounty can only be cancelled early while nobody has submitted, and every poster's history (bounties posted,
 *         bounties that paid out, and bounties taken back after people had submitted) is kept here for anyone to see.
 *
 *         `address(0)` means native HYPE. Tokens that take a fee on transfer are refused. A flat fee in HYPE per new
 *         bounty goes to the fee vault; the owner can change it (at most `MAX_FEE`) and nothing else.
 */
contract BountyBoard is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_FEE = 1 ether;
    uint256 public constant MIN_DURATION = 1 hours;
    uint256 public constant MAX_DURATION = 365 days;
    uint256 public constant MAX_TITLE = 120;
    uint256 public constant MAX_DETAILS = 2000;
    uint256 public constant MAX_LINK = 300;

    struct Bounty {
        address poster;
        uint40 createdAt;
        uint40 deadline;
        bool closed;
        address token;
        /// @notice Can award as well as the poster (address(0) = the poster alone).
        address judge;
        /// @notice Everything deposited for this bounty.
        uint256 reward;
        /// @notice Awarded to hunters so far.
        uint256 paid;
        /// @notice Returned to the poster when the bounty was closed.
        uint256 refunded;
        uint32 submissions;
        string title;
        string details;
    }

    struct Submission {
        address hunter;
        uint40 submittedAt;
        uint40 updatedAt;
        uint256 awarded;
        string link;
    }

    struct PosterStats {
        uint32 posted;
        /// @notice Bounties that awarded something.
        uint32 paidOut;
        /// @notice Bounties whose poster took back unawarded reward after at least one submission.
        uint32 takenBackAfterWork;
    }

    address payable public immutable feeVault;
    uint256 public fee;
    Bounty[] private _bounties;
    mapping(uint256 => Submission[]) private _subs;
    mapping(uint256 => mapping(address => uint256)) private _subIndex; // index + 1
    mapping(address => uint256[]) private _byPoster;
    mapping(address => uint256[]) private _byHunter;
    mapping(address => PosterStats) public posterStats;

    event BountyPosted(
        uint256 indexed id,
        address indexed poster,
        address indexed token,
        uint256 reward,
        uint40 deadline,
        address judge,
        string title
    );
    event RewardAdded(uint256 indexed id, uint256 amount, uint256 reward);
    event DeadlineExtended(uint256 indexed id, uint40 deadline);
    event Submitted(uint256 indexed id, address indexed hunter, uint256 index, string link);
    event Awarded(uint256 indexed id, address indexed hunter, uint256 amount, address by);
    event Closed(uint256 indexed id, uint256 refunded, bool cancelled);
    event FeeSet(uint256 fee);

    error InvalidConfig();
    error BadBounty();
    error BadText();
    error WrongValue(uint256 expected);
    error NotPoster();
    error NotAllowed();
    error NotOpen();
    error PastDeadline();
    error BeforeDeadline(uint256 deadline);
    error HasSubmissions();
    error NoSubmission();
    error BadAmount();
    error ShortTransfer();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint256 fee_) Ownable(owner_) {
        if (feeVault_ == address(0) || fee_ > MAX_FEE) revert InvalidConfig();
        feeVault = feeVault_;
        fee = fee_;
        emit FeeSet(fee_);
    }

    // ----------------------------------------------------------------- poster

    /**
     * @notice Posts a bounty with `amount` of `token` as the reward. For HYPE send `amount` plus the fee; for a token
     *         approve `amount` first and send only the fee. `judge` (optional) can award too.
     */
    function post(
        address token,
        uint256 amount,
        uint40 deadline,
        address judge,
        string calldata title,
        string calldata details
    ) external payable nonReentrant returns (uint256 id) {
        if (
            amount == 0 || judge == msg.sender || deadline < block.timestamp + MIN_DURATION
                || deadline > block.timestamp + MAX_DURATION
        ) {
            revert BadBounty();
        }
        uint256 t = bytes(title).length;
        if (t == 0 || t > MAX_TITLE || bytes(details).length > MAX_DETAILS) revert BadText();
        uint256 expected = token == address(0) ? amount + fee : fee;
        if (msg.value != expected) revert WrongValue(expected);
        _pull(token, amount);
        id = _bounties.length;
        Bounty storage b = _bounties.push();
        b.poster = msg.sender;
        b.createdAt = uint40(block.timestamp);
        b.deadline = deadline;
        b.token = token;
        b.judge = judge;
        b.reward = amount;
        b.title = title;
        b.details = details;
        _byPoster[msg.sender].push(id);
        ++posterStats[msg.sender].posted;
        if (fee != 0) _send(address(0), feeVault, fee);
        emit BountyPosted(id, msg.sender, token, amount, deadline, judge, title);
    }

    /// @notice Adds to an open bounty's reward (poster only). HYPE as value, or a token via approval.
    function addReward(uint256 id, uint256 amount) external payable nonReentrant {
        Bounty storage b = _open(id);
        if (msg.sender != b.poster) revert NotPoster();
        if (amount == 0) revert BadAmount();
        uint256 expected = b.token == address(0) ? amount : 0;
        if (msg.value != expected) revert WrongValue(expected);
        _pull(b.token, amount);
        b.reward += amount;
        emit RewardAdded(id, amount, b.reward);
    }

    /// @notice Moves the deadline later (poster only), at most a year from now.
    function extend(uint256 id, uint40 deadline) external {
        Bounty storage b = _open(id);
        if (msg.sender != b.poster) revert NotPoster();
        if (deadline <= b.deadline || deadline > block.timestamp + MAX_DURATION) revert BadBounty();
        b.deadline = deadline;
        emit DeadlineExtended(id, deadline);
    }

    /**
     * @notice Pays `amount` of the reward to a hunter who submitted. The poster or the judge can award, before or
     *         after the deadline, to as many submissions as they like until the reward runs out.
     */
    function award(uint256 id, address hunter, uint256 amount) external nonReentrant {
        Bounty storage b = _open(id);
        if (msg.sender != b.poster && (b.judge == address(0) || msg.sender != b.judge)) revert NotAllowed();
        uint256 idx = _subIndex[id][hunter];
        if (idx == 0) revert NoSubmission();
        if (amount == 0 || amount > b.reward - b.paid) revert BadAmount();
        if (b.paid == 0) ++posterStats[b.poster].paidOut;
        b.paid += amount;
        _subs[id][idx - 1].awarded += amount;
        if (b.paid == b.reward) {
            b.closed = true;
            emit Closed(id, 0, false);
        }
        _send(b.token, hunter, amount);
        emit Awarded(id, hunter, amount, msg.sender);
    }

    /// @notice Takes a bounty down before anyone has submitted, returning the whole reward.
    function cancel(uint256 id) external nonReentrant {
        Bounty storage b = _open(id);
        if (msg.sender != b.poster) revert NotPoster();
        if (b.submissions != 0) revert HasSubmissions();
        _close(id, b, true);
    }

    /// @notice After the deadline, returns whatever hasn't been awarded to the poster and closes the bounty.
    function reclaim(uint256 id) external nonReentrant {
        Bounty storage b = _open(id);
        if (msg.sender != b.poster) revert NotPoster();
        if (block.timestamp < b.deadline) revert BeforeDeadline(b.deadline);
        if (b.submissions != 0) ++posterStats[b.poster].takenBackAfterWork;
        _close(id, b, false);
    }

    // ----------------------------------------------------------------- hunter

    /// @notice Submits a link to your work before the deadline. Submitting again replaces your link.
    function submit(uint256 id, string calldata link) external {
        Bounty storage b = _open(id);
        if (block.timestamp >= b.deadline) revert PastDeadline();
        if (msg.sender == b.poster || msg.sender == b.judge) revert NotAllowed();
        uint256 n = bytes(link).length;
        if (n == 0 || n > MAX_LINK) revert BadText();
        uint256 idx = _subIndex[id][msg.sender];
        if (idx == 0) {
            _subs[id].push(
                Submission({
                    hunter: msg.sender,
                    submittedAt: uint40(block.timestamp),
                    updatedAt: uint40(block.timestamp),
                    awarded: 0,
                    link: link
                })
            );
            idx = _subs[id].length;
            _subIndex[id][msg.sender] = idx;
            ++b.submissions;
            _byHunter[msg.sender].push(id);
        } else {
            Submission storage s = _subs[id][idx - 1];
            s.link = link;
            s.updatedAt = uint40(block.timestamp);
        }
        emit Submitted(id, msg.sender, idx - 1, link);
    }

    // ------------------------------------------------------------------ views

    function bountyCount() external view returns (uint256) {
        return _bounties.length;
    }

    function getBounty(uint256 id) external view returns (Bounty memory) {
        return _bounties[id];
    }

    /// @notice Submissions to a bounty, `limit` of them from `start`.
    function getSubmissions(uint256 id, uint256 start, uint256 limit) external view returns (Submission[] memory out) {
        Submission[] storage all = _subs[id];
        uint256 end = start + limit > all.length ? all.length : start + limit;
        if (start >= end) return out;
        out = new Submission[](end - start);
        for (uint256 i = start; i < end; ++i) {
            out[i - start] = all[i];
        }
    }

    /// @notice Whether `hunter` submitted to a bounty, and their submission.
    function submissionOf(uint256 id, address hunter) external view returns (bool found, Submission memory s) {
        uint256 idx = _subIndex[id][hunter];
        if (idx != 0) return (true, _subs[id][idx - 1]);
    }

    function bountiesBy(address poster) external view returns (uint256[] memory) {
        return _byPoster[poster];
    }

    function bountiesSubmittedTo(address hunter) external view returns (uint256[] memory) {
        return _byHunter[hunter];
    }

    function setFee(uint256 f) external onlyOwner {
        if (f > MAX_FEE) revert InvalidConfig();
        fee = f;
        emit FeeSet(f);
    }

    // --------------------------------------------------------------- internal

    function _open(uint256 id) private view returns (Bounty storage b) {
        if (id >= _bounties.length) revert BadBounty();
        b = _bounties[id];
        if (b.closed) revert NotOpen();
    }

    function _close(uint256 id, Bounty storage b, bool cancelled) private {
        uint256 left = b.reward - b.paid;
        b.closed = true;
        b.refunded = left;
        if (left != 0) _send(b.token, b.poster, left);
        emit Closed(id, left, cancelled);
    }

    function _pull(address token, uint256 amount) private {
        if (token == address(0)) return;
        uint256 before = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        if (IERC20(token).balanceOf(address(this)) - before != amount) revert ShortTransfer();
    }

    function _send(address token, address to, uint256 amount) private {
        if (token != address(0)) return IERC20(token).safeTransfer(to, amount);
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
