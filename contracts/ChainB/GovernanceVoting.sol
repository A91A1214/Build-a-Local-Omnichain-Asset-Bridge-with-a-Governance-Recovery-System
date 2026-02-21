// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract GovernanceVoting {
    IERC20 public votingToken;
    uint256 public proposalCount;

    struct Proposal {
        uint256 id;
        bytes data;
        uint256 votesFor;
        bool executed;
        mapping(address => bool) hasVoted;
    }

    mapping(uint256 => Proposal) public proposals;

    event ProposalCreated(uint256 proposalId, bytes data);
    event ProposalPassed(uint256 proposalId, bytes data);

    constructor(address _votingToken) {
        votingToken = IERC20(_votingToken);
    }

    function createProposal(bytes calldata data) external {
        uint256 proposalId = proposalCount++;
        Proposal storage p = proposals[proposalId];
        p.id = proposalId;
        p.data = data;
        emit ProposalCreated(proposalId, data);
    }

    function vote(uint256 proposalId) external {
        Proposal storage p = proposals[proposalId];
        require(!p.hasVoted[msg.sender], "Already voted");
        require(!p.executed, "Already executed");

        uint256 weight = votingToken.balanceOf(msg.sender);
        require(weight > 0, "No voting power");

        p.votesFor += weight;
        p.hasVoted[msg.sender] = true;

        // Simple majority rule for simulation: if votes > 50% of total supply (or just a fixed threshold for simplicity)
        // Here we use a fixed threshold or just check if it's large enough.
        // For the sake of the task, let's say 1000 tokens needed to pass.
        if (p.votesFor >= 1000 * 10**18 && !p.executed) {
            p.executed = true;
            emit ProposalPassed(proposalId, p.data);
        }
    }
}
