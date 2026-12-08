package LMS.LeaveManagement.security;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.Set;

public final class RbacConstants {

    public static final String SUPER_ADMIN_EMAIL = "superadmin@gmail.com";
    public static final String SUPER_ADMIN_NAME = "Super Admin";

    public static final Set<String> OFFICIAL_ADMIN_EMAILS = Set.of(
        SUPER_ADMIN_EMAIL,
        "manideep@gmail.com",
        "sushil@gmail.com",
        "gaurav@gmail.com"
    );

    public static final String ROLE_ADMIN = "ADMIN";
    public static final String ROLE_MANAGER = "MANAGER";
    public static final String ROLE_EMPLOYEE = "EMPLOYEE";
    public static final String ROLE_USER = "USER";

    public static final Set<String> VALID_ROLES = Set.of(
        ROLE_ADMIN, ROLE_MANAGER, ROLE_EMPLOYEE, ROLE_USER
    );

    public static final Set<String> VALID_LEAVE_TYPES = Set.of(
        "CASUAL", "SICK", "EARNED", "OTHER"
    );

    public static final Map<String, String> PERMISSION_DESCRIPTIONS = Map.ofEntries(
        Map.entry("EMPLOYEE_READ_ALL", "View all employee and user records"),
        Map.entry("EMPLOYEE_CREATE", "Create new employee, manager, or user records"),
        Map.entry("EMPLOYEE_UPDATE", "Update employee records and assign roles or managers"),
        Map.entry("EMPLOYEE_DELETE", "Delete employee or user records"),
        Map.entry("USER_MANAGE", "Manage user accounts and role assignments"),
        Map.entry("LEAVE_APPROVE_ALL", "Approve or reject leave applications"),
        Map.entry("EMPLOYEE_READ_ASSIGNED", "View employees assigned to this manager"),
        Map.entry("EMPLOYEE_UPDATE_ASSIGNED", "Edit permitted info for assigned employees"),
        Map.entry("LEAVE_MANAGE_ASSIGNED", "Approve or reject assigned leave requests"),
        Map.entry("LEAVE_APPLY", "Submit new leave applications"),
        Map.entry("LEAVE_READ_OWN", "Check personal leave status and history"),
        Map.entry("REPORT_READ_OWN", "View personal leave reports and summary"),
        Map.entry("PROFILE_READ_OWN", "View personal profile information"),
        Map.entry("PROFILE_UPDATE_OWN", "Update personal profile information")
    );

    public static final Map<String, List<String>> ROLE_PERMISSIONS = Map.of(
        ROLE_ADMIN, List.of(
            "EMPLOYEE_READ_ALL", "EMPLOYEE_CREATE", "EMPLOYEE_UPDATE", "EMPLOYEE_DELETE",
            "USER_MANAGE", "LEAVE_APPROVE_ALL",
            "EMPLOYEE_READ_ASSIGNED", "EMPLOYEE_UPDATE_ASSIGNED", "LEAVE_MANAGE_ASSIGNED",
            "LEAVE_APPLY", "LEAVE_READ_OWN", "REPORT_READ_OWN",
            "PROFILE_READ_OWN", "PROFILE_UPDATE_OWN"
        ),
        ROLE_MANAGER, List.of(
            "EMPLOYEE_READ_ASSIGNED", "EMPLOYEE_UPDATE_ASSIGNED", "LEAVE_MANAGE_ASSIGNED",
            "LEAVE_APPLY", "LEAVE_READ_OWN", "REPORT_READ_OWN",
            "PROFILE_READ_OWN", "PROFILE_UPDATE_OWN"
        ),
        ROLE_EMPLOYEE, List.of(
            "LEAVE_APPLY", "LEAVE_READ_OWN", "REPORT_READ_OWN",
            "PROFILE_READ_OWN", "PROFILE_UPDATE_OWN"
        ),
        ROLE_USER, List.of(
            "PROFILE_READ_OWN", "PROFILE_UPDATE_OWN"
        )
    );

    private RbacConstants() {
    }

    public static String normalizeRole(String role) {
        if (role == null || role.isBlank()) {
            return ROLE_EMPLOYEE;
        }
        String clean = stripRolePrefix(role);
        return VALID_ROLES.contains(clean) ? clean : ROLE_EMPLOYEE;
    }

    public static String parseStrictRole(String role, String defaultWhenBlank) {
        if (role == null || role.isBlank()) {
            return defaultWhenBlank;
        }
        String clean = stripRolePrefix(role);
        if (!VALID_ROLES.contains(clean)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid role '" + role.trim() + "'. Allowed roles: ADMIN, MANAGER, EMPLOYEE, USER");
        }
        return clean;
    }

    public static String parseValidLeaveType(String leaveType) {
        if (leaveType == null || leaveType.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Leave type is required");
        }
        String clean = leaveType.trim().toUpperCase();
        if (!VALID_LEAVE_TYPES.contains(clean)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid leave type '" + leaveType.trim() + "'. Allowed types: CASUAL, SICK, EARNED, OTHER");
        }
        return clean;
    }

    private static String stripRolePrefix(String role) {
        String clean = role.trim().toUpperCase();
        return clean.startsWith("ROLE_") ? clean.substring(5) : clean;
    }

    public static List<String> getPermissionsForRole(String role) {
        return ROLE_PERMISSIONS.getOrDefault(normalizeRole(role), ROLE_PERMISSIONS.get(ROLE_USER));
    }

    public static boolean isSuperAdminEmail(String email) {
        return email != null && SUPER_ADMIN_EMAIL.equalsIgnoreCase(email.trim());
    }

    public static boolean isOfficialAdminEmail(String email) {
        return email != null && OFFICIAL_ADMIN_EMAILS.contains(email.trim().toLowerCase());
    }

    /**
     * Matches an approver assignment/share text (e.g. "Manideep Sir (manideep@gmail.com)")
     * using exact email-token boundaries when emails are present, or exact comma/semicolon
     * delimited name segments when no email is present, preventing substring IDOR.
     */
    public static boolean matchesApproverText(String fieldText, String actorEmail, String actorName) {
        if (fieldText == null || fieldText.isBlank()) {
            return false;
        }
        String text = fieldText.trim().toLowerCase();
        String cleanEmail = actorEmail != null ? actorEmail.trim().toLowerCase() : "";
        String cleanName = actorName != null ? actorName.trim().toLowerCase() : "";

        if (!cleanEmail.isBlank() && containsEmailToken(text, cleanEmail)) {
            return true;
        }
        if (text.contains("@") || cleanName.isBlank()) {
            return false;
        }
        for (String segment : text.split("[,;]")) {
            if (segment.trim().equals(cleanName)) {
                return true;
            }
        }
        return false;
    }

    public static boolean containsEmailToken(String text, String email) {
        if (text == null || text.isBlank() || email == null || email.isBlank()) {
            return false;
        }
        int idx = text.indexOf(email);
        while (idx >= 0) {
            boolean validStart = idx == 0 || !isEmailChar(text.charAt(idx - 1));
            int endIdx = idx + email.length();
            boolean validEnd = endIdx == text.length() || !isEmailChar(text.charAt(endIdx));
            if (validStart && validEnd) {
                return true;
            }
            idx = text.indexOf(email, idx + 1);
        }
        return false;
    }

    private static boolean isEmailChar(char c) {
        return Character.isLetterOrDigit(c)
                || c == '.' || c == '_' || c == '%' || c == '+' || c == '-' || c == '@';
    }
}
