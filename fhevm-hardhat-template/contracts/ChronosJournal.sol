// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint32, euint8, ebool, externalEuint32, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title ChronosJournal - Privacy-Preserving Time Tracking and Analytics
/// @notice A FHEVM-enabled contract for encrypted time tracking and efficiency analysis
/// @dev All time data is encrypted using euint32 and euint8 types
contract ChronosJournal is ZamaEthereumConfig {
    // ============ Constants ============
    uint8 public constant CATEGORY_WORK = 1;
    uint8 public constant CATEGORY_STUDY = 2;
    uint8 public constant CATEGORY_REST = 3;
    uint8 public constant CATEGORY_OTHER = 4;

    // ============ Structs ============
    struct TimeRecord {
        euint32 duration;      // Duration in minutes (encrypted)
        euint8 category;       // Category: 1=Work, 2=Study, 3=Rest, 4=Other
        bytes32[] tags;        // Tag hashes (plaintext, optional)
        uint256 timestamp;     // Record timestamp (plaintext)
        address owner;         // Record owner
    }

    struct TimeGoal {
        euint32 targetDuration;  // Target duration in minutes (encrypted)
        euint8 category;         // Category
        uint256 deadline;        // Deadline timestamp
        uint256 createdAt;       // Creation timestamp
        address owner;           // Goal owner
        bool isActive;           // Whether goal is active
    }

    // ============ Storage ============
    mapping(uint256 => TimeRecord) private _records;
    mapping(uint256 => TimeGoal) private _goals;
    mapping(address => uint256[]) private _userRecords;
    mapping(address => uint256[]) private _userGoals;

    uint256 private _recordCounter;
    uint256 private _goalCounter;

    // ============ Events ============
    event TimeRecordAdded(uint256 indexed recordId, address indexed owner, uint256 timestamp);
    event TimeRecordUpdated(uint256 indexed recordId, address indexed owner);
    event TimeRecordDeleted(uint256 indexed recordId, address indexed owner);
    event GoalCreated(uint256 indexed goalId, address indexed owner, uint256 deadline);
    event GoalUpdated(uint256 indexed goalId, address indexed owner);
    event TotalTimeCalculated(address indexed caller, bytes32 totalTimeHandle);

    // ============ Modifiers ============
    modifier onlyRecordOwner(uint256 recordId) {
        require(_records[recordId].owner == msg.sender, "Not record owner");
        _;
    }

    modifier onlyGoalOwner(uint256 goalId) {
        require(_goals[goalId].owner == msg.sender, "Not goal owner");
        _;
    }

    modifier validCategory(uint8 category) {
        require(
            category >= CATEGORY_WORK && category <= CATEGORY_OTHER,
            "Invalid category"
        );
        _;
    }

    // ============ Time Record Functions ============

    /// @notice Add a new time record
    /// @param duration Encrypted duration in minutes
    /// @param category Encrypted category (1-4)
    /// @param tags Array of tag hashes (plaintext)
    /// @param inputProof Input proof for encrypted values
    function addTimeRecord(
        externalEuint32 duration,
        externalEuint8 category,
        bytes32[] calldata tags,
        bytes calldata inputProof
    ) external {
        euint32 encryptedDuration = FHE.fromExternal(duration, inputProof);
        euint8 encryptedCategory = FHE.fromExternal(category, inputProof);

        uint256 recordId = ++_recordCounter;
        _records[recordId] = TimeRecord({
            duration: encryptedDuration,
            category: encryptedCategory,
            tags: tags,
            timestamp: block.timestamp,
            owner: msg.sender
        });

        _userRecords[msg.sender].push(recordId);

        // Grant ACL permissions
        FHE.allowThis(encryptedDuration);
        FHE.allow(encryptedDuration, msg.sender);
        FHE.allowThis(encryptedCategory);
        FHE.allow(encryptedCategory, msg.sender);

        emit TimeRecordAdded(recordId, msg.sender, block.timestamp);
    }

    /// @notice Update an existing time record
    /// @param recordId Record ID to update
    /// @param duration New encrypted duration
    /// @param category New encrypted category
    /// @param tags New tags array
    /// @param inputProof Input proof
    function updateTimeRecord(
        uint256 recordId,
        externalEuint32 duration,
        externalEuint8 category,
        bytes32[] calldata tags,
        bytes calldata inputProof
    ) external onlyRecordOwner(recordId) {
        euint32 encryptedDuration = FHE.fromExternal(duration, inputProof);
        euint8 encryptedCategory = FHE.fromExternal(category, inputProof);

        _records[recordId].duration = encryptedDuration;
        _records[recordId].category = encryptedCategory;
        _records[recordId].tags = tags;

        // Re-authorize
        FHE.allowThis(encryptedDuration);
        FHE.allow(encryptedDuration, msg.sender);
        FHE.allowThis(encryptedCategory);
        FHE.allow(encryptedCategory, msg.sender);

        emit TimeRecordUpdated(recordId, msg.sender);
    }

    /// @notice Delete a time record
    /// @param recordId Record ID to delete
    function deleteTimeRecord(uint256 recordId) external onlyRecordOwner(recordId) {
        delete _records[recordId];
        
        // Remove from user's record list
        uint256[] storage userRecords = _userRecords[msg.sender];
        for (uint256 i = 0; i < userRecords.length; i++) {
            if (userRecords[i] == recordId) {
                userRecords[i] = userRecords[userRecords.length - 1];
                userRecords.pop();
                break;
            }
        }

        emit TimeRecordDeleted(recordId, msg.sender);
    }

    /// @notice Get a time record
    /// @param recordId Record ID
    /// @return record Time record (encrypted)
    function getTimeRecord(uint256 recordId) external view returns (TimeRecord memory record) {
        return _records[recordId];
    }

    /// @notice Get user's record IDs
    /// @param user User address
    /// @return Array of record IDs
    function getUserRecords(address user) external view returns (uint256[] memory) {
        return _userRecords[user];
    }

    /// @notice Get records by date range
    /// @param user User address
    /// @param startDate Start timestamp
    /// @param endDate End timestamp
    /// @return Array of record IDs in range
    function getTimeRecordsByDateRange(
        address user,
        uint256 startDate,
        uint256 endDate
    ) public view returns (uint256[] memory) {
        uint256[] memory allRecords = _userRecords[user];
        uint256[] memory temp = new uint256[](allRecords.length);
        uint256 count = 0;

        for (uint256 i = 0; i < allRecords.length; i++) {
            uint256 recordId = allRecords[i];
            uint256 timestamp = _records[recordId].timestamp;
            if (timestamp >= startDate && timestamp <= endDate) {
                temp[count] = recordId;
                count++;
            }
        }

        uint256[] memory result = new uint256[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = temp[i];
        }
        return result;
    }

    // ============ Statistics Functions ============

    /// @notice Calculate total time from record IDs
    /// @param recordIds Array of record IDs
    /// @return Total time (encrypted)
    function calculateTotalTime(uint256[] memory recordIds) public returns (euint32) {
        euint32 total = FHE.asEuint32(0);
        for (uint256 i = 0; i < recordIds.length; i++) {
            TimeRecord memory record = _records[recordIds[i]];
            total = FHE.add(total, record.duration);
        }
        FHE.allowThis(total);
        FHE.allow(total, msg.sender); // Also allow the caller to decrypt
        return total;
    }

    /// @notice Calculate part * 100 (for percentage calculation)
    /// @param part Part value (encrypted)
    /// @return Multiplied value (encrypted, part * 100)
    /// @dev Note: Division by total must be done off-chain after decryption
    ///      FHEVM div/rem operations require plaintext divisors
    function calculatePercentageNumerator(euint32 part) external returns (euint32) {
        euint32 multiplied = FHE.mul(part, FHE.asEuint32(100));
        FHE.allowThis(multiplied);
        FHE.allow(multiplied, msg.sender); // Also allow the caller to decrypt
        return multiplied;
    }

    /// @notice Calculate category-specific time
    /// @param recordIds Array of record IDs
    /// @param category Category to filter (1-4)
    /// @return Total time for category (encrypted)
    function calculateCategoryTime(
        uint256[] memory recordIds,
        uint8 category
    ) public returns (euint32) {
        euint32 total = FHE.asEuint32(0);
        euint8 categoryPlain = FHE.asEuint8(category);
        
        for (uint256 i = 0; i < recordIds.length; i++) {
            TimeRecord memory record = _records[recordIds[i]];
            ebool isMatch = FHE.eq(record.category, categoryPlain);
            euint32 contribution = FHE.select(isMatch, record.duration, FHE.asEuint32(0));
            total = FHE.add(total, contribution);
        }
        
        FHE.allowThis(total);
        FHE.allow(total, msg.sender); // Also allow the caller to decrypt
        return total;
    }

    /// @notice Calculate efficiency score numerator: (workTime * 60 + studyTime * 40) * 100
    /// @param workTime Work time (encrypted)
    /// @param studyTime Study time (encrypted)
    /// @return Efficiency numerator (encrypted)
    /// @dev Note: Division by totalTime * 100 must be done off-chain after decryption
    ///      FHEVM div/rem operations require plaintext divisors
    ///      Final efficiency = numerator / (totalTime * 100)
    function calculateEfficiencyScoreNumerator(
        euint32 workTime,
        euint32 studyTime
    ) public returns (euint32) {
        // efficiency numerator = workTime * 60 + studyTime * 40
        euint32 workWeighted = FHE.mul(workTime, FHE.asEuint32(60));
        euint32 studyWeighted = FHE.mul(studyTime, FHE.asEuint32(40));
        euint32 numerator = FHE.add(workWeighted, studyWeighted);
        
        FHE.allowThis(numerator);
        FHE.allow(numerator, msg.sender); // Also allow the caller to decrypt
        return numerator;
    }

    /// @notice Batch analytics calculation (one transaction = one signature)
    /// @param recordIds Array of record IDs
    /// @return totalHandle Total time (encrypted)
    /// @return categoryHandles Times by category [work, study, rest, other]
    /// @return efficiencyHandle Efficiency score numerator (encrypted)
    function getAnalyticsBatch(uint256[] memory recordIds) external returns (
        euint32 totalHandle,
        euint32[4] memory categoryHandles,
        euint32 efficiencyHandle
    ) {
        // Calculate total time once
        totalHandle = calculateTotalTime(recordIds);

        // Calculate category times
        for (uint8 i = 0; i < 4; i++) {
            categoryHandles[i] = calculateCategoryTime(recordIds, i + 1);
        }

        // Calculate efficiency score
        efficiencyHandle = calculateEfficiencyScoreNumerator(categoryHandles[0], categoryHandles[1]);
    }

    // ============ Goal Functions ============

    /// @notice Create a new time goal
    /// @param targetDuration Target duration in minutes (encrypted)
    /// @param category Category (encrypted)
    /// @param deadline Deadline timestamp
    /// @param inputProof Input proof
    function createGoal(
        externalEuint32 targetDuration,
        externalEuint8 category,
        uint256 deadline,
        bytes calldata inputProof
    ) external {
        require(deadline > block.timestamp, "Deadline must be in future");

        euint32 encryptedTarget = FHE.fromExternal(targetDuration, inputProof);
        euint8 encryptedCategory = FHE.fromExternal(category, inputProof);

        uint256 goalId = ++_goalCounter;
        _goals[goalId] = TimeGoal({
            targetDuration: encryptedTarget,
            category: encryptedCategory,
            deadline: deadline,
            createdAt: block.timestamp,
            owner: msg.sender,
            isActive: true
        });

        _userGoals[msg.sender].push(goalId);

        // Grant ACL
        FHE.allowThis(encryptedTarget);
        FHE.allow(encryptedTarget, msg.sender);
        FHE.allowThis(encryptedCategory);
        FHE.allow(encryptedCategory, msg.sender);

        emit GoalCreated(goalId, msg.sender, deadline);
    }

    /// @notice Calculate goal progress numerator: actualTime * 100
    /// @param goalId Goal ID
    /// @return Completion numerator (encrypted, actualTime * 100)
    /// @dev Note: Division by targetDuration must be done off-chain after decryption
    function calculateGoalProgress(uint256 goalId) external returns (euint32) {
        TimeGoal memory goal = _goals[goalId];
        require(goal.isActive, "Goal not active");

        // Get actual time for category in date range
        uint256[] memory recordIds = getTimeRecordsByDateRange(
            goal.owner,
            goal.createdAt,
            goal.deadline
        );

        // Sum up time for matching category (encrypted comparison)
        euint32 actualTime = FHE.asEuint32(0);
        for (uint256 i = 0; i < recordIds.length; i++) {
            TimeRecord memory record = _records[recordIds[i]];
            ebool isMatch = FHE.eq(record.category, goal.category);
            euint32 contribution = FHE.select(isMatch, record.duration, FHE.asEuint32(0));
            actualTime = FHE.add(actualTime, contribution);
        }

        // completion numerator = actualTime * 100
        euint32 multiplied = FHE.mul(actualTime, FHE.asEuint32(100));
        
        FHE.allowThis(multiplied);
        FHE.allow(multiplied, msg.sender); // Also allow the caller to decrypt
        
        // Note: Division by targetDuration must be done off-chain after decryption
        // Return as euint32 to match calculateTotalTime behavior
        return multiplied;
    }

    /// @notice Get user's goals
    /// @param user User address
    /// @return Array of goal IDs
    function getUserGoals(address user) external view returns (uint256[] memory) {
        return _userGoals[user];
    }

    /// @notice Get a goal
    /// @param goalId Goal ID
    /// @return goal Time goal (encrypted)
    function getGoal(uint256 goalId) external view returns (TimeGoal memory goal) {
        return _goals[goalId];
    }

    /// @notice Update goal status
    /// @param goalId Goal ID
    /// @param isActive New active status
    function updateGoalStatus(uint256 goalId, bool isActive) external onlyGoalOwner(goalId) {
        _goals[goalId].isActive = isActive;
        emit GoalUpdated(goalId, msg.sender);
    }
}
