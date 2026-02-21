// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";

interface IWrappedToken {
    function mint(address to, uint256 amount) external;
    function burn(address from, uint256 amount) external;
}

contract BridgeMint is AccessControl {
    bytes32 public constant RELAYER_ROLE = keccak256("RELAYER_ROLE");
    
    IWrappedToken public wrappedToken;
    uint256 public burnNonce;
    mapping(uint256 => bool) public processedMintNonces;

    event Minted(address indexed user, uint256 amount, uint256 nonce);
    event Burned(address indexed user, uint256 amount, uint256 nonce);

    constructor(address _wrappedToken, address admin, address relayer) {
        wrappedToken = IWrappedToken(_wrappedToken);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(RELAYER_ROLE, relayer);
    }

    function mintWrapped(address user, uint256 amount, uint256 _nonce) external onlyRole(RELAYER_ROLE) {
        require(!processedMintNonces[_nonce], "Nonce already processed");
        processedMintNonces[_nonce] = true;
        wrappedToken.mint(user, amount);
        emit Minted(user, amount, _nonce);
    }

    function burn(uint256 amount) external {
        uint256 currentNonce = burnNonce++;
        wrappedToken.burn(msg.sender, amount);
        emit Burned(msg.sender, amount, currentNonce);
    }
}
