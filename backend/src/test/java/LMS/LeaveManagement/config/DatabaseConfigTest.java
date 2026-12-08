package LMS.LeaveManagement.config;

import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.util.ReflectionTestUtils;

import javax.sql.DataSource;

import static org.assertj.core.api.Assertions.assertThat;

public class DatabaseConfigTest {

    @Test
    @DisplayName("Should preserve H2 test datasource when DATABASE_URL is set in system properties")
    void shouldUseH2WhenSpringDatasourceUrlIsH2DespiteDatabaseUrl() throws Exception {
        String previous = System.getProperty("DATABASE_URL");
        System.setProperty("DATABASE_URL", "jdbc:postgresql://prod-host.example.com:5432/live_db?sslmode=require");
        try {
            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles("test");

            DatabaseConfig cfg = new DatabaseConfig();
            ReflectionTestUtils.setField(cfg, "databaseUrl", "jdbc:postgresql://prod-host.example.com:5432/live_db");
            ReflectionTestUtils.setField(cfg, "springDatasourceUrl", "jdbc:h2:mem:guard_test_db;DB_CLOSE_DELAY=-1");
            ReflectionTestUtils.setField(cfg, "defaultUsername", "sa");
            ReflectionTestUtils.setField(cfg, "defaultPassword", "");
            ReflectionTestUtils.setField(cfg, "environment", env);

            DataSource ds = cfg.dataSource();
            assertThat(ds).isInstanceOf(HikariDataSource.class);
            try (HikariDataSource hikari = (HikariDataSource) ds) {
                assertThat(hikari.getJdbcUrl()).startsWith("jdbc:h2:mem:guard_test_db");
                assertThat(hikari.getDriverClassName()).isEqualTo("org.h2.Driver");
            }
        } finally {
            if (previous == null) {
                System.clearProperty("DATABASE_URL");
            } else {
                System.setProperty("DATABASE_URL", previous);
            }
        }
    }
}
