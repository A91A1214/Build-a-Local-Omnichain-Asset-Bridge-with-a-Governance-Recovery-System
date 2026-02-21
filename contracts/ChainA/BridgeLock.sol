// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

contract BridgeLock is AccessControl, Pausable {
    bytes32 public constant RELAYER_ROLE = keccak256("RELAYER_ROLE");
    bytes32 public constant EMERGENCY_ROLE = keccak256("EMERGENCY_ROLE");

    IERC20 public vaultToken;
    uint256 public nonce;
    mapping(uint256 => bool) public processedNonces;

    event Locked(address indexed user, uint256 amount, uint256 nonce);
    event Unlocked(address indexed user, uint256 amount, uint256 nonce);

    constructor(address _vaultToken, address admin, address relayer) {
        vaultToken = IERC20(_vaultToken);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(RELAYER_ROLE, relayer);
    }

    function lock(uint256 amount) external whenNotPaused {
        require(amount > 0, "Amount must be greater than 0");
        uint256 currentNonce = nonce++;
        vaultToken.transferFrom(msg.sender, address(this), amount);
        emit Locked(msg.sender, amount, currentNonce);
    }

    function unlock(address user, uint256 amount, uint256 _nonce) external onlyRole(RELAYER_ROLE) whenNotPaused {
        require(!processedNonces[_nonce], "Nonce already processed");
        processedNonces[_nonce] = true;
        vaultToken.transfer(user, amount);
        emit Unlocked(user, amount, _nonce);
    }

    function pause() external onlyRole(EMERGENCY_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }
}
