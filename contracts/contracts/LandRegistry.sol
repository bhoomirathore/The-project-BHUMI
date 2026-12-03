// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

contract LandRegistry is AccessControl, Pausable {
    bytes32 public constant RELAYER_ROLE = keccak256("RELAYER_ROLE");

    struct Record {
        bytes32 docHash;
        address relayer;
        uint64 timestamp;
        uint32 version;
    }

    mapping(bytes32 => Record) private records;

    error EmptyHash();
    error AlreadyAnchored();

    event LandRecordAnchored(
        bytes32 indexed landKey,
        bytes32 docHash,
        uint32 version,
        address indexed relayer,
        uint64 timestamp
    );

    constructor(address admin, address relayer) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(RELAYER_ROLE, relayer);
    }

    function anchor(bytes32 landKey, bytes32 docHash)
        external
        onlyRole(RELAYER_ROLE)
        whenNotPaused
    {
        if (docHash == bytes32(0)) revert EmptyHash();
        Record storage r = records[landKey];
        if (r.docHash == docHash) revert AlreadyAnchored();

        r.docHash = docHash;
        r.relayer = msg.sender;
        r.timestamp = uint64(block.timestamp);
        r.version += 1;

        emit LandRecordAnchored(landKey, docHash, r.version, msg.sender, r.timestamp);
    }

    function getLandRecord(bytes32 landKey)
        external
        view
        returns (bytes32 docHash, address relayer, uint64 timestamp, uint32 version)
    {
        Record memory r = records[landKey];
        return (r.docHash, r.relayer, r.timestamp, r.version);
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }
}
