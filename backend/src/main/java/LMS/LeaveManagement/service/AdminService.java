package LMS.LeaveManagement.service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import LMS.LeaveManagement.entity.LeaveRequest;
import LMS.LeaveManagement.entity.User;
import LMS.LeaveManagement.repository.LeaveRequestRepository;
import LMS.LeaveManagement.repository.UserRepository;
import LMS.LeaveManagement.security.RbacConstants;
import org.springframework.security.core.Authentication;

@Service
@Transactional
public class AdminService {

    private final LeaveRequestRepository leaveRepository;
    private final UserRepository userRepository;

    public AdminService(LeaveRequestRepository leaveRepository) {
        this(leaveRepository, null);
    }

    @Autowired
    public AdminService(LeaveRequestRepository leaveRepository, UserRepository userRepository) {
        this.leaveRepository = leaveRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAllLeaves() {
        return getAllLeaves(null);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAllLeaves(Authentication authentication) {
        String email = extractEmail(authentication);
        boolean isSuperAdmin = isSuperAdminOrUnscoped(email);
        String adminName = resolveAdminName(email);

        return leaveRepository.findAll().stream()
            .filter(leave -> isLeaveVisibleToAdmin(leave, email, adminName, isSuperAdmin))
            .sorted((a, b) -> b.getId().compareTo(a.getId()))
            .map(this::mapLeaveToResponse)
            .collect(Collectors.toList());
    }

    private String extractEmail(Authentication authentication) {
        return authentication != null && authentication.getName() != null
                ? authentication.getName().trim().toLowerCase()
                : "";
    }

    private boolean isSuperAdminOrUnscoped(String email) {
        return RbacConstants.isSuperAdminEmail(email) || email.isBlank();
    }

    private String resolveAdminName(String email) {
        if (userRepository != null && !email.isBlank()) {
            User currentAdmin = userRepository.findByEmail(email).orElse(null);
            if (currentAdmin != null && currentAdmin.getName() != null) {
                return currentAdmin.getName().trim().toLowerCase();
            }
        }
        return "";
    }

    private boolean isLeaveVisibleToAdmin(
            LeaveRequest leave, String email, String adminName, boolean isSuperAdmin) {
        if (isSuperAdmin) {
            return true;
        }
        String assigned = leave.getAssignedAdmin() != null ? leave.getAssignedAdmin() : "";
        String shared = leave.getSharedWith() != null ? leave.getSharedWith() : "";

        boolean matchesAssigned = RbacConstants.matchesApproverText(assigned, email, adminName);
        boolean matchesShared = RbacConstants.matchesApproverText(shared, email, adminName);
        boolean isAssignedToAll = assigned.trim().toLowerCase().contains("all admins") || assigned.isBlank();

        return matchesAssigned || matchesShared || isAssignedToAll;
    }

    private Map<String, Object> mapLeaveToResponse(LeaveRequest leave) {
        Map<String, Object> map = new HashMap<>();
        map.put("id", leave.getId());
        map.put("employeeId", leave.getUser() != null ? leave.getUser().getId() : null);
        map.put("employeeName", leave.getUser() != null ? leave.getUser().getName() : "Unknown");
        map.put("employeeEmail", leave.getUser() != null ? leave.getUser().getEmail() : "Unknown");
        map.put("leaveType", leave.getLeaveType());
        map.put("fromDate", leave.getFromDate());
        map.put("toDate", leave.getToDate());
        map.put("reason", leave.getReason());
        map.put("status", leave.getStatus());
        map.put("rejectionReason", leave.getRejectionReason() != null ? leave.getRejectionReason() : "");
        map.put("assignedAdmin", leave.getAssignedAdmin() != null ? leave.getAssignedAdmin() : "All Admins");
        map.put("sharedWith", leave.getSharedWith() != null ? leave.getSharedWith() : "");
        map.put("createdAt", leave.getCreatedAt() != null ? leave.getCreatedAt().toString() : "");
        return map;
    }

    public Map<String, Object> updateLeaveStatus(Long id, String newStatus) {
        return updateLeaveStatus(id, newStatus, null, null);
    }

    public Map<String, Object> updateLeaveStatus(Long id, String newStatus, Authentication authentication) {
        return updateLeaveStatus(id, newStatus, null, authentication);
    }

    public Map<String, Object> updateLeaveStatus(
            Long id, String newStatus, String rejectionReason, Authentication authentication) {
        if (id == null) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Leave ID is required");
        }
        if (newStatus == null || 
            (!newStatus.equalsIgnoreCase("APPROVED") && !newStatus.equalsIgnoreCase("REJECTED"))) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Status must be either APPROVED or REJECTED");
        }

        LeaveRequest leave = leaveRepository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND, "Leave request not found with id: " + id));

        String email = extractEmail(authentication);
        boolean isSuperAdmin = isSuperAdminOrUnscoped(email);
        if (!isSuperAdmin && !isLeaveVisibleToAdmin(leave, email, resolveAdminName(email), false)) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN, "You are not authorized to review a leave request assigned to another admin");
        }

        String normalizedStatus = newStatus.toUpperCase();
        leave.setStatus(normalizedStatus);
        if ("REJECTED".equals(normalizedStatus) && rejectionReason != null && !rejectionReason.isBlank()) {
            leave.setRejectionReason(rejectionReason.trim());
        } else if ("APPROVED".equals(normalizedStatus)) {
            leave.setRejectionReason(null);
        }
        leaveRepository.save(leave);

        Map<String, Object> response = new HashMap<>();
        response.put("message", "Leave request #" + id + " has been " + normalizedStatus);
        response.put("id", leave.getId());
        response.put("status", leave.getStatus());
        response.put("rejectionReason", leave.getRejectionReason() != null ? leave.getRejectionReason() : "");
        return response;
    }
}
