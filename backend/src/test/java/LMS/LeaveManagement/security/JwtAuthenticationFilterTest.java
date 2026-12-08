package LMS.LeaveManagement.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class JwtAuthenticationFilterTest {

    @Mock
    private UserDetailsService userDetailsService;

    @Mock
    private FilterChain filterChain;

    private JwtService jwtService;
    private JwtAuthenticationFilter filter;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        jwtService = new JwtService(
                "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970", 3600000L);
        filter = new JwtAuthenticationFilter(jwtService, userDetailsService);
    }

    @Test
    @DisplayName("Valid Bearer token should authenticate even when stale ACCESS_TOKEN cookie is present")
    void testValidBearerTokenNotShadowedByStaleCookie() throws Exception {
        UserDetails emp = User.withUsername("john@settribe.com").password("x").roles("EMPLOYEE").build();
        String validToken = jwtService.generateToken(emp);
        when(userDetailsService.loadUserByUsername("john@settribe.com")).thenReturn(emp);

        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/auth/me");
        req.setCookies(new Cookie("ACCESS_TOKEN", "stale.invalid.cookie"));
        req.addHeader("Authorization", "Bearer " + validToken);
        MockHttpServletResponse res = new MockHttpServletResponse();

        filter.doFilter(req, res, filterChain);

        assertThat(res.getStatus()).isEqualTo(200);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNotNull();
        assertThat(SecurityContextHolder.getContext().getAuthentication().getName()).isEqualTo("john@settribe.com");
        verify(filterChain, times(1)).doFilter(req, res);
    }

    @Test
    @DisplayName("Valid ACCESS_TOKEN cookie should authenticate when Authorization header is absent")
    void testValidCookieAuthenticatesWithoutHeader() throws Exception {
        UserDetails emp = User.withUsername("john@settribe.com").password("x").roles("EMPLOYEE").build();
        String validToken = jwtService.generateToken(emp);
        when(userDetailsService.loadUserByUsername("john@settribe.com")).thenReturn(emp);

        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/auth/me");
        req.setCookies(new Cookie("ACCESS_TOKEN", validToken));
        MockHttpServletResponse res = new MockHttpServletResponse();

        filter.doFilter(req, res, filterChain);

        assertThat(res.getStatus()).isEqualTo(200);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNotNull();
        verify(filterChain, times(1)).doFilter(req, res);
    }
}
