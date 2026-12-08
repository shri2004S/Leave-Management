package LMS.LeaveManagement.service;

import LMS.LeaveManagement.entity.Permission;
import LMS.LeaveManagement.entity.Role;
import LMS.LeaveManagement.entity.User;
import LMS.LeaveManagement.repository.RoleRepository;
import LMS.LeaveManagement.repository.UserRepository;
import LMS.LeaveManagement.security.RbacConstants;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;

    public CustomUserDetailsService(UserRepository userRepository) {
        this(userRepository, null);
    }

    @Autowired
    public CustomUserDetailsService(UserRepository userRepository, RoleRepository roleRepository) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
    }

    private boolean isOfficialAdmin(String email) {
        return RbacConstants.isOfficialAdminEmail(email);
    }

    @Override
    public UserDetails loadUserByUsername(String email)
            throws UsernameNotFoundException {

        String cleanEmail = email != null ? email.trim().toLowerCase() : "";
        User user = userRepository.findByEmail(cleanEmail)
                .or(() -> userRepository.findByEmail(email))
                .orElse(null);

        // Auto-provision official admin if missing in database
        if (user == null && isOfficialAdmin(cleanEmail)) {
            user = new User();
            user.setEmail(cleanEmail);
            user.setName(cleanEmail.contains("superadmin") ? RbacConstants.SUPER_ADMIN_NAME
                    : cleanEmail.contains("manideep") ? "Manideep Sir"
                            : cleanEmail.contains("sushil") ? "Sushil Sir"
                                    : cleanEmail.contains("gaurav") ? "Gaurav Sir" : "Admin");
            user.setRole(RbacConstants.ROLE_ADMIN);
            user.setPassword("$2a$10$baN/1DaM95ALzvOHcy6FPeXLvk.sZXXHwciSnSNAaeOfi666iaGI6");
            syncAdminRoleEntity(user);
            try {
                user = userRepository.saveAndFlush(user);
            } catch (Exception ignored) {
            }
        }

        if (user == null) {
            throw new UsernameNotFoundException("User not found: " + email);
        }

        boolean adminUser = isOfficialAdmin(cleanEmail) || isOfficialAdmin(user.getEmail());

        if (adminUser && (!RbacConstants.ROLE_ADMIN.equalsIgnoreCase(user.getRole())
                || needsAdminRoleLinkSync(user))) {
            user.setRole(RbacConstants.ROLE_ADMIN);
            syncAdminRoleEntity(user);
            try {
                userRepository.saveAndFlush(user);
            } catch (Exception ignored) {
            }
        }

        String rawRole = adminUser ? RbacConstants.ROLE_ADMIN
                : (user.getRole() != null ? user.getRole().trim().toUpperCase() : RbacConstants.ROLE_EMPLOYEE);
        String cleanRole = RbacConstants.normalizeRole(rawRole);

        Set<SimpleGrantedAuthority> authoritySet = new LinkedHashSet<>();
        authoritySet.add(new SimpleGrantedAuthority("ROLE_" + cleanRole));
        authoritySet.add(new SimpleGrantedAuthority(cleanRole));

        Role assignedRole = user.getAssignedRole();
        boolean assignedRoleMatchesEffective = assignedRole != null
                && cleanRole.equalsIgnoreCase(assignedRole.getName());
        if (assignedRoleMatchesEffective && assignedRole.getPermissions() != null
                && !assignedRole.getPermissions().isEmpty()) {
            for (Permission permission : assignedRole.getPermissions()) {
                if (permission != null && permission.getName() != null && !permission.getName().isBlank()) {
                    authoritySet.add(new SimpleGrantedAuthority(permission.getName().trim().toUpperCase()));
                }
            }
        } else {
            for (String perm : RbacConstants.getPermissionsForRole(cleanRole)) {
                authoritySet.add(new SimpleGrantedAuthority(perm));
            }
        }

        List<SimpleGrantedAuthority> authorities = new ArrayList<>(authoritySet);

        return org.springframework.security.core.userdetails.User
                .withUsername(user.getEmail())
                .password(user.getPassword())
                .authorities(authorities)
                .build();
    }

    private boolean needsAdminRoleLinkSync(User user) {
        if (roleRepository == null) {
            return false;
        }
        return user.getAssignedRole() == null
                || !RbacConstants.ROLE_ADMIN.equalsIgnoreCase(user.getAssignedRole().getName());
    }

    private void syncAdminRoleEntity(User user) {
        if (roleRepository != null) {
            roleRepository.findByNameIgnoreCase(RbacConstants.ROLE_ADMIN).ifPresent(user::setAssignedRole);
        }
    }
}
