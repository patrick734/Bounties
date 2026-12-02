// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {BountyFeeVault} from "../src/BountyFeeVault.sol";
import {BountyBoard} from "../src/BountyBoard.sol";

contract Coin is ERC20 {
    constructor() ERC20("Coin", "COIN") {
        _mint(msg.sender, 1e30);
    }
}

contract TaxCoin is ERC20 {
    constructor() ERC20("Tax", "TAX") {
        _mint(msg.sender, 1e30);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            super._update(from, address(0xdead), value / 100);
            value -= value / 100;
        }
        super._update(from, to, value);
    }
}

contract BountyBoardTest is Test {
    BountyFeeVault vault;
    BountyBoard board;
    Coin coin;
    address owner = makeAddr("owner");
    address treasury = makeAddr("treasury");
    address poster = makeAddr("poster");
    address judge = makeAddr("judge");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address constant HYPE = address(0);
    uint256 constant FEE = 0.02 ether;
    uint40 deadline;

    function setUp() public {
        vault = new BountyFeeVault(owner, treasury);
        board = new BountyBoard(owner, payable(address(vault)), FEE);
        coin = new Coin();
        coin.transfer(poster, 1e24);
        vm.deal(poster, 100 ether);
        vm.prank(poster);
        coin.approve(address(board), type(uint256).max);
        deadline = uint40(block.timestamp + 7 days);
    }

    function _postHype(uint256 amount, address j) internal returns (uint256) {
        vm.prank(poster);
        return board.post{value: amount + FEE}(HYPE, amount, deadline, j, "Build a logo", "SVG, two colours");
    }

    function _submit(uint256 id, address who, string memory link) internal {
        vm.prank(who);
        board.submit(id, link);
    }

    function test_postSubmitAwardSplit() public {
        uint256 id = _postHype(10 ether, address(0));
        assertEq(address(board).balance, 10 ether);
        assertEq(address(vault).balance, FEE);
        _submit(id, alice, "https://a.example/1");
        _submit(id, bob, "https://b.example/1");
        _submit(id, alice, "https://a.example/2"); // replaces alice's link, not a second entry
        BountyBoard.Bounty memory b = board.getBounty(id);
        assertEq(b.submissions, 2);
        BountyBoard.Submission[] memory subs = board.getSubmissions(id, 0, 10);
        assertEq(subs.length, 2);
        assertEq(subs[0].link, "https://a.example/2");

        vm.prank(poster);
        board.award(id, alice, 7 ether);
        vm.prank(poster);
        board.award(id, bob, 3 ether);
        assertEq(alice.balance, 7 ether);
        assertEq(bob.balance, 3 ether);
        b = board.getBounty(id);
        assertTrue(b.closed); // fully paid closes it
        assertEq(b.paid, 10 ether);
        (bool found, BountyBoard.Submission memory s) = board.submissionOf(id, alice);
        assertTrue(found);
        assertEq(s.awarded, 7 ether);
        (uint32 posted, uint32 paidOut, uint32 back) = board.posterStats(poster);
        assertEq(posted, 1);
        assertEq(paidOut, 1);
        assertEq(back, 0);
        assertEq(address(board).balance, 0);
    }

    function test_tokenBountyAndJudge() public {
        vm.prank(poster);
        uint256 id = board.post{value: FEE}(address(coin), 500e18, deadline, judge, "Audit", "");
        _submit(id, alice, "https://report");
        vm.prank(bob);
        vm.expectRevert(BountyBoard.NotAllowed.selector);
        board.award(id, alice, 1);
        vm.prank(judge);
        vm.expectRevert(BountyBoard.NotAllowed.selector); // the judge can't submit
        board.submit(id, "x");
        vm.prank(judge);
        board.award(id, alice, 200e18);
        assertEq(coin.balanceOf(alice), 200e18);
    }

    function test_awardRules() public {
        uint256 id = _postHype(1 ether, address(0));
        vm.prank(poster);
        vm.expectRevert(BountyBoard.NoSubmission.selector); // only to someone who submitted
        board.award(id, alice, 1 ether);
        _submit(id, alice, "x");
        vm.prank(poster);
        vm.expectRevert(BountyBoard.BadAmount.selector);
        board.award(id, alice, 2 ether);
        vm.prank(poster);
        vm.expectRevert(BountyBoard.NotAllowed.selector); // posters can't submit to their own bounty
        board.submit(id, "x");
    }

    function test_cancelOnlyBeforeAnySubmission() public {
        uint256 id = _postHype(1 ether, address(0));
        uint256 id2 = _postHype(2 ether, address(0));
        uint256 before = poster.balance;
        vm.prank(poster);
        board.cancel(id);
        assertEq(poster.balance - before, 1 ether);
        vm.expectRevert(BountyBoard.NotOpen.selector);
        _submit(id, alice, "x");

        _submit(id2, alice, "x");
        vm.prank(poster);
        vm.expectRevert(BountyBoard.HasSubmissions.selector);
        board.cancel(id2);
    }

    function test_reclaimAfterDeadlineIsOnTheRecord() public {
        uint256 id = _postHype(4 ether, address(0));
        _submit(id, alice, "x");
        vm.prank(poster);
        vm.expectRevert(abi.encodeWithSelector(BountyBoard.BeforeDeadline.selector, deadline));
        board.reclaim(id);
        vm.prank(poster);
        board.award(id, alice, 1 ether);
        vm.warp(deadline);
        vm.prank(bob);
        vm.expectRevert(BountyBoard.PastDeadline.selector);
        board.submit(id, "late");
        uint256 before = poster.balance;
        vm.prank(poster);
        board.reclaim(id);
        assertEq(poster.balance - before, 3 ether);
        BountyBoard.Bounty memory b = board.getBounty(id);
        assertEq(b.refunded, 3 ether);
        (, uint32 paidOut, uint32 back) = board.posterStats(poster);
        assertEq(paidOut, 1);
        assertEq(back, 1);
    }

    function test_reclaimWithNoSubmissionsIsClean() public {
        uint256 id = _postHype(1 ether, address(0));
        vm.warp(deadline);
        vm.prank(poster);
        board.reclaim(id);
        (,, uint32 back) = board.posterStats(poster);
        assertEq(back, 0);
    }

    function test_awardAfterDeadlineAndTopUpAndExtend() public {
        uint256 id = _postHype(1 ether, address(0));
        vm.prank(poster);
        vm.expectRevert(abi.encodeWithSelector(BountyBoard.WrongValue.selector, 2 ether));
        board.addReward{value: 1 ether}(id, 2 ether);
        vm.prank(poster);
        board.addReward{value: 2 ether}(id, 2 ether);
        assertEq(board.getBounty(id).reward, 3 ether);
        vm.prank(poster);
        board.extend(id, deadline + 7 days);
        vm.prank(poster);
        vm.expectRevert(BountyBoard.BadBounty.selector);
        board.extend(id, deadline);
        _submit(id, alice, "x");
        vm.warp(deadline + 8 days);
        vm.prank(poster);
        board.award(id, alice, 3 ether); // the poster can still pay after the deadline
        assertTrue(board.getBounty(id).closed);
    }

    function test_postValidation() public {
        vm.startPrank(poster);
        vm.expectRevert(BountyBoard.BadBounty.selector);
        board.post{value: FEE}(HYPE, 0, deadline, address(0), "t", "");
        vm.expectRevert(BountyBoard.BadBounty.selector);
        board.post{value: 1 ether + FEE}(HYPE, 1 ether, uint40(block.timestamp + 10 minutes), address(0), "t", "");
        vm.expectRevert(BountyBoard.BadBounty.selector);
        board.post{value: 1 ether + FEE}(HYPE, 1 ether, deadline, poster, "t", "");
        vm.expectRevert(BountyBoard.BadText.selector);
        board.post{value: 1 ether + FEE}(HYPE, 1 ether, deadline, address(0), "", "");
        vm.expectRevert(abi.encodeWithSelector(BountyBoard.WrongValue.selector, 1 ether + FEE));
        board.post{value: 1 ether}(HYPE, 1 ether, deadline, address(0), "t", "");
        TaxCoin tax = new TaxCoin();
        tax.approve(address(board), type(uint256).max);
        vm.expectRevert(BountyBoard.ShortTransfer.selector);
        board.post{value: FEE}(address(tax), 1e18, deadline, address(0), "t", "");
        vm.stopPrank();
    }

    function test_listsAndFee() public {
        uint256 a = _postHype(1 ether, address(0));
        uint256 b = _postHype(1 ether, address(0));
        _submit(b, alice, "x");
        assertEq(board.bountiesBy(poster).length, 2);
        assertEq(board.bountiesSubmittedTo(alice)[0], b);
        assertEq(board.getSubmissions(a, 0, 5).length, 0);
        assertEq(board.getSubmissions(b, 1, 5).length, 0);
        vm.prank(owner);
        vm.expectRevert(BountyBoard.InvalidConfig.selector);
        board.setFee(2 ether);
        vault.withdraw();
        assertEq(treasury.balance, 2 * FEE);
    }

    /// Whatever the split and timing, the escrow pays out exactly what was put in.
    function testFuzz_escrowAddsUp(uint96 reward, uint96 toAlice, uint96 toBob, bool reclaimAfter) public {
        reward = uint96(bound(reward, 1, 50 ether));
        toAlice = uint96(bound(toAlice, 0, reward));
        toBob = uint96(bound(toBob, 0, reward - toAlice));
        uint256 id = _postHype(reward, address(0));
        _submit(id, alice, "a");
        _submit(id, bob, "b");
        if (toAlice > 0) {
            vm.prank(poster);
            board.award(id, alice, toAlice);
        }
        if (toBob > 0) {
            vm.prank(poster);
            board.award(id, bob, toBob);
        }
        uint256 before = poster.balance;
        if (reclaimAfter && !board.getBounty(id).closed) {
            vm.warp(deadline);
            vm.prank(poster);
            board.reclaim(id);
        }
        uint256 back = poster.balance - before;
        assertEq(alice.balance + bob.balance + back + address(board).balance, reward);
        assertEq(alice.balance, toAlice);
        assertEq(bob.balance, toBob);
    }
}
