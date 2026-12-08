import { useEffect, useState, useMemo, useCallback } from "react";
import "./AdminLeaveManagement.css";

import { ADMIN_API_URL, ADMIN_USERS_API_URL, api } from "../apiConfig";
import { calculateLeaveDays } from "../utils/dateUtils";

function AdminLeaveManagement() {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [approverFilter, setApproverFilter] = useState("ALL");
  const [searchTerm, setSearchTerm] = useState("");

  const currentUser = useMemo(() => {
    try {
      const saved = localStorage.getItem("leaveUser");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  }, []);

  const isSuperAdmin = useMemo(() => {
    return currentUser?.email?.trim().toLowerCase() === "superadmin@gmail.com";
  }, [currentUser]);

  // Super Admin "Add Admin User" State
  const [adminUsers, setAdminUsers] = useState([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [newAdminError, setNewAdminError] = useState("");
  const [newAdminSuccess, setNewAdminSuccess] = useState("");
  const [createAdminLoading, setCreateAdminLoading] = useState(false);

  const fetchAdmins = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      setLoadingAdmins(true);
      const res = await api.get(`${ADMIN_USERS_API_URL}/admins`);
      setAdminUsers(res.data || []);
    } catch (err) {
      console.error("Failed to load admin users:", err);
    } finally {
      setLoadingAdmins(false);
    }
  }, [isSuperAdmin]);

  async function handleCreateAdmin(e) {
    e.preventDefault();
    setNewAdminError("");
    setNewAdminSuccess("");

    const email = newAdminEmail.trim().toLowerCase();
    const password = newAdminPassword;

    if (!email || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(email)) {
      setNewAdminError("Please enter a valid admin email address.");
      return;
    }
    if (!password || password.length < 6) {
      setNewAdminError("Password must be at least 6 characters.");
      return;
    }
    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
      setNewAdminError("Password must include at least one uppercase letter, one lowercase letter, and one number.");
      return;
    }

    setCreateAdminLoading(true);
    try {
      const res = await api.post(`${ADMIN_USERS_API_URL}/create-admin`, {
        email,
        password,
      });
      setNewAdminSuccess(res.data?.message || `Admin account for ${email} created successfully!`);
      setNewAdminEmail("");
      setNewAdminPassword("");
      fetchAdmins();
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Failed to create admin user.";
      setNewAdminError(msg);
    } finally {
      setCreateAdminLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    if (isSuperAdmin) {
      api.get(`${ADMIN_USERS_API_URL}/admins`)
        .then((res) => {
          if (active) setAdminUsers(res.data || []);
        })
        .catch((err) => {
          console.error("Failed to load admin users:", err);
        });
    }
    return () => {
      active = false;
    };
  }, [isSuperAdmin]);

  // Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState({
    show: false,
    id: null,
    newStatus: null,
    employeeName: null,
    rejectionReason: "",
  });

  async function fetchAllLeaves() {
    setLoading(true);
    setError("");
    const token = localStorage.getItem("leaveToken");
    const user = localStorage.getItem("leaveUser");

    if (!token && !user) {
      setError("Admin session not found. Please log in.");
      setLoading(false);
      return;
    }

    try {
      const response = await api.get(ADMIN_API_URL);
      setLeaves(response.data || []);
    } catch (err) {
      const status = err.response?.status;
      const resMsg = err.response?.data?.message;
      setError(
        status === 403
          ? "Access Denied: You must be an ADMIN to access this portal."
          : resMsg || err.message || "Failed to connect to the backend."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function loadLeaves() {
      setLoading(true);
      setError("");
      const token = localStorage.getItem("leaveToken");
      const user = localStorage.getItem("leaveUser");

      if (!token && !user) {
        if (active) {
          setError("Admin session not found. Please log in.");
          setLoading(false);
        }
        return;
      }

      try {
        const response = await api.get(ADMIN_API_URL);
        if (active) setLeaves(response.data || []);
      } catch (err) {
        if (!active) return;
        const status = err.response?.status;
        const resMsg = err.response?.data?.message;
        setError(
          status === 403
            ? "Access Denied: You must be an ADMIN to access this portal."
            : resMsg || err.message || "Failed to connect to the backend."
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    loadLeaves();
    return () => {
      active = false;
    };
  }, []);

  // Trigger modal confirmation
  function promptStatusUpdate(id, newStatus, employeeName) {
    setConfirmModal({
      show: true,
      id,
      newStatus,
      employeeName: employeeName || "Employee",
      rejectionReason: "",
    });
  }

  // Execute status update
  async function executeStatusUpdate() {
    const { id, newStatus, rejectionReason } = confirmModal;
    if (!id || !newStatus) return;

    setConfirmModal({ show: false, id: null, newStatus: null, employeeName: null, rejectionReason: "" });
    setActionLoadingId(id);
    setError("");
    setSuccessMessage("");

    try {
      const payload =
        newStatus === "REJECTED" && rejectionReason.trim()
          ? { status: newStatus, rejectionReason: rejectionReason.trim() }
          : { status: newStatus };
      const response = await api.put(`${ADMIN_API_URL}/${id}/status`, payload);

      const data = response.data || {};
      setSuccessMessage(data.message || `Leave application #${id} has been ${newStatus}.`);
      fetchAllLeaves();
    } catch (err) {
      const resMsg = err.response?.data?.message;
      setError(resMsg || err.message || "Failed to update leave request status.");
    } finally {
      setActionLoadingId(null);
    }
  }

  const approverFilterOptions = useMemo(() => {
    const map = new Map([
      ["manideep@gmail.com", "Manideep Sir"],
      ["sushil@gmail.com", "Sushil Sir"],
      ["gaurav@gmail.com", "Gaurav Sir"],
    ]);
    adminUsers.forEach((adm) => {
      if (adm?.email && adm.email.toLowerCase() !== "superadmin@gmail.com") {
        map.set(adm.email.toLowerCase(), adm.name || adm.email);
      }
    });
    leaves.forEach((l) => {
      const text = l?.assignedAdmin || "";
      const match = text.match(/^(.+?)\s*\(([^)]+)\)$/);
      if (match) {
        map.set(match[2].trim().toLowerCase(), match[1].trim());
      }
    });
    return Array.from(map.entries()).map(([emailKey, label]) => ({ emailKey, label }));
  }, [adminUsers, leaves]);

  // Filtered leaves
  const filteredLeaves = useMemo(() => {
    return leaves.filter((leave) => {
      const matchStatus =
        statusFilter === "ALL" ||
        leave.status.toUpperCase() === statusFilter.toUpperCase();

      const matchType =
        typeFilter === "ALL" ||
        leave.leaveType.toUpperCase() === typeFilter.toUpperCase();

      const matchApprover =
        approverFilter === "ALL" ||
        (leave.assignedAdmin && leave.assignedAdmin.toLowerCase().includes(approverFilter.toLowerCase())) ||
        (leave.sharedWith && leave.sharedWith.toLowerCase().includes(approverFilter.toLowerCase()));

      const matchSearch =
        !searchTerm.trim() ||
        (leave.employeeName &&
          leave.employeeName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (leave.employeeEmail &&
          leave.employeeEmail.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (leave.reason &&
          leave.reason.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (leave.assignedAdmin &&
          leave.assignedAdmin.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (leave.sharedWith &&
          leave.sharedWith.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (leave.id && String(leave.id).includes(searchTerm.trim()));

      return matchStatus && matchType && matchApprover && matchSearch;
    });
  }, [leaves, statusFilter, typeFilter, approverFilter, searchTerm]);

  // Statistics
  const stats = useMemo(() => {
    return {
      total: leaves.length,
      pending: leaves.filter((l) => l.status === "PENDING").length,
      approved: leaves.filter((l) => l.status === "APPROVED").length,
      rejected: leaves.filter((l) => l.status === "REJECTED").length,
    };
  }, [leaves]);

  // Helper for duration days (calculates working days excluding weekends)
  const getDaysCount = (from, to) => {
    return calculateLeaveDays(from, to);
  };

  // Helper for initials
  const getInitials = (name) => {
    if (!name) return "E";
    const parts = name.trim().split(" ");
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <section className="admin-management-container">
      {/* 1. Statistics Cards */}
      <div className="admin-metrics-grid">
        <div className="admin-metric-card stat-total">
          <div className="metric-icon-box">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="8.5" cy="7" r="4"></circle>
              <polyline points="17 11 19 13 23 9"></polyline>
            </svg>
          </div>
          <div className="metric-text-box">
            <span className="metric-tag">TOTAL APPLICATIONS</span>
            <h3 className="metric-number">{stats.total}</h3>
          </div>
        </div>

        <div className="admin-metric-card stat-pending">
          <div className="metric-icon-box">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <polyline points="12 6 12 12 16 14"></polyline>
            </svg>
          </div>
          <div className="metric-text-box">
            <span className="metric-tag">PENDING APPROVAL</span>
            <h3 className="metric-number">{stats.pending}</h3>
          </div>
        </div>

        <div className="admin-metric-card stat-approved">
          <div className="metric-icon-box">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
              <polyline points="22 4 12 14.01 9 11.01"></polyline>
            </svg>
          </div>
          <div className="metric-text-box">
            <span className="metric-tag">APPROVED LEAVES</span>
            <h3 className="metric-number">{stats.approved}</h3>
          </div>
        </div>

        <div className="admin-metric-card stat-rejected">
          <div className="metric-icon-box">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="15" y1="9" x2="9" y2="15"></line>
              <line x1="9" y1="9" x2="15" y2="15"></line>
            </svg>
          </div>
          <div className="metric-text-box">
            <span className="metric-tag">REJECTED LEAVES</span>
            <h3 className="metric-number">{stats.rejected}</h3>
          </div>
        </div>
      </div>

      {/* SUPER ADMIN ONLY SECTION: ADD ADMIN USER */}
      {isSuperAdmin && (
        <div id="superadmin-add-admin-section" className="superadmin-controls-card">
          <div className="superadmin-header">
            <div className="superadmin-title-wrap">
              <span className="superadmin-badge">👑 SUPER ADMIN DASHBOARD ONLY</span>
              <h2 className="superadmin-title">Add Administrator User</h2>
              <p className="superadmin-desc">
                Only you as Super Admin have access to this section. Create official administrator accounts with full review and approval privileges.
              </p>
            </div>
          </div>

          {newAdminSuccess && (
            <div className="superadmin-alert success">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              <span>{newAdminSuccess}</span>
            </div>
          )}

          {newAdminError && (
            <div className="superadmin-alert error">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <span>{newAdminError}</span>
            </div>
          )}

          <form onSubmit={handleCreateAdmin} className="superadmin-form">
            <div className="superadmin-input-group">
              <label htmlFor="adminEmail">Admin Email ID *</label>
              <input
                id="adminEmail"
                type="email"
                placeholder="e.g. ramesh@settribe.com"
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                required
              />
            </div>

            <div className="superadmin-input-group">
              <label htmlFor="adminPassword">Password *</label>
              <input
                id="adminPassword"
                type="password"
                placeholder="e.g. Password@123"
                value={newAdminPassword}
                onChange={(e) => setNewAdminPassword(e.target.value)}
                required
              />
            </div>

            <div className="superadmin-action-wrap">
              <button
                type="submit"
                className="superadmin-submit-btn"
                disabled={createAdminLoading}
              >
                {createAdminLoading ? (
                  <>
                    <span className="spinner-border-sm"></span> Creating...
                  </>
                ) : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="12" y1="5" x2="12" y2="19"></line>
                      <line x1="5" y1="12" x2="19" y2="12"></line>
                    </svg>
                    Add Admin User
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Current Administrators Overview */}
          <div className="superadmin-admins-list-wrap">
            <h3 className="superadmin-subhead">Registered Administrators ({adminUsers.length})</h3>
            {loadingAdmins ? (
              <p className="superadmin-loading-text">Loading administrators...</p>
            ) : (
              <div className="superadmin-admins-grid">
                {adminUsers.map((adm) => (
                  <div key={adm.id} className="superadmin-admin-chip">
                    <div className="admin-chip-avatar">
                      {getInitials(adm.name)}
                    </div>
                    <div className="admin-chip-info">
                      <span className="admin-chip-name">{adm.name}</span>
                      <span className="admin-chip-email">{adm.email}</span>
                    </div>
                    <span className="admin-chip-badge">ADMIN</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Admin Header & Refresh */}
      <div className="admin-section-header">
        <div>
          <span className="admin-eyebrow-pill">
            {isSuperAdmin ? "👑 SUPER ADMIN VIEW — ORGANIZATION-WIDE" : "📋 ASSIGNED TO YOU"}
          </span>
          <h2>{isSuperAdmin ? "Organization Leave Management" : "My Review Requests"}</h2>
          <p className="admin-subtitle-desc">
            {isSuperAdmin
              ? "Viewing leave requests from all employees across the organization."
              : `Viewing leave applications submitted directly to you (${currentUser?.name || currentUser?.email || "Admin"}).`}
          </p>
        </div>

        <button
          className="admin-sync-btn"
          onClick={fetchAllLeaves}
          disabled={loading}
          title="Fetch latest applications"
        >
          <svg className={loading ? "spin" : ""} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path>
          </svg>
          <span>{loading ? "Refreshing..." : "Refresh Applications"}</span>
        </button>
      </div>

      {/* 3. Search and Filters Toolbar */}
      <div className="admin-filter-toolbar">
        <div className="admin-search-wrapper">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <input
            type="text"
            placeholder="Search employee name, email, or reason..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="admin-dropdown-group">
          <div className="admin-select-field">
            <label htmlFor="adminStatusFilter">Status:</label>
            <select
              id="adminStatusFilter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All ({stats.total})</option>
              <option value="PENDING">Pending ({stats.pending})</option>
              <option value="APPROVED">Approved ({stats.approved})</option>
              <option value="REJECTED">Rejected ({stats.rejected})</option>
            </select>
          </div>

          {isSuperAdmin ? (
            <div className="admin-select-field">
              <label htmlFor="adminApproverFilter">Approver:</label>
              <select
                id="adminApproverFilter"
                value={approverFilter}
                onChange={(e) => setApproverFilter(e.target.value)}
              >
                <option value="ALL">All Approvers</option>
                {approverFilterOptions.map((opt) => (
                  <option key={opt.emailKey} value={opt.emailKey}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="admin-select-field">
              <label>Approver:</label>
              <span style={{ fontSize: "0.82rem", fontWeight: 700, color: "#15803d", background: "#f0fdf4", padding: "6px 12px", borderRadius: "8px", border: "1px solid #bbf7d0", display: "inline-flex", alignItems: "center", gap: "5px" }}>
                ⭐ Assigned to You
              </span>
            </div>
          )}

          <div className="admin-select-field">
            <label htmlFor="adminTypeFilter">Leave Type:</label>
            <select
              id="adminTypeFilter"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              <option value="CASUAL">Casual</option>
              <option value="SICK">Sick</option>
              <option value="EARNED">Earned</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4. Feedback Notifications */}
      {successMessage && (
        <div className="admin-alert-banner success" role="status">
          <span className="banner-icon">✓</span>
          <span>{successMessage}</span>
          <button className="banner-close" onClick={() => setSuccessMessage("")}>×</button>
        </div>
      )}

      {error && (
        <div className="admin-alert-banner error" role="alert">
          <span className="banner-icon">⚠</span>
          <span>{error}</span>
          <button className="banner-retry" onClick={fetchAllLeaves}>Retry</button>
        </div>
      )}

      {/* 5. Organization Leave Requests Table */}
      {loading ? (
        <div className="admin-loading-card">
          <div className="admin-spinner"></div>
          <p>Loading employee leave records...</p>
        </div>
      ) : filteredLeaves.length === 0 ? (
        <div className="admin-empty-card">
          <div className="empty-circle-icon">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
              <line x1="8" y1="21" x2="16" y2="21"></line>
              <line x1="12" y1="17" x2="12" y2="21"></line>
            </svg>
          </div>
          <h3>No Leave Applications Found</h3>
          <p>
            {searchTerm || statusFilter !== "ALL" || typeFilter !== "ALL"
              ? "No applications matched your search or filter criteria."
              : "No employee leave applications have been submitted yet."}
          </p>
        </div>
      ) : (
        <div className="admin-table-frame">
          <table className="admin-data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Employee</th>
                <th>Category</th>
                <th>Duration &amp; Dates</th>
                <th>Reason</th>
                <th>Current Status</th>
                <th className="actions-header-th">Approval Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredLeaves.map((leave) => {
                const days = getDaysCount(leave.fromDate, leave.toDate);
                const statusLower = String(leave.status).toLowerCase();
                const initials = getInitials(leave.employeeName);
                const isActionLoading = actionLoadingId === leave.id;

                return (
                  <tr key={leave.id}>
                    <td>
                      <span className="admin-id-pill">#{leave.id}</span>
                    </td>

                    <td>
                      <div className="employee-info-cell">
                        <div className="emp-avatar-circle">{initials}</div>
                        <div className="emp-text-details">
                          <strong className="emp-name-text">
                            {leave.employeeName || "Unknown Employee"}
                          </strong>
                          <span className="emp-email-text">
                            {leave.employeeEmail || "No Email Provided"}
                          </span>
                          <span className="emp-assigned-badge" title={`Assigned To: ${leave.assignedAdmin || "All Admins"}`}>
                            To: {leave.assignedAdmin || "All Admins"}
                          </span>
                          {currentUser?.email && leave.assignedAdmin && leave.assignedAdmin.toLowerCase().includes(currentUser.email.toLowerCase()) && (
                            <span className="emp-assigned-badge" style={{ background: "#dcfce7", color: "#15803d", borderColor: "#86efac", fontWeight: 700 }} title="Assigned directly to you">
                              ⭐ Assigned to You
                            </span>
                          )}
                          {leave.sharedWith && leave.sharedWith !== leave.assignedAdmin && (
                            <span className="emp-shared-badge" title={`Shared With: ${leave.sharedWith}`}>
                              CC: {leave.sharedWith}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className={`admin-type-badge ${String(leave.leaveType).toLowerCase()}`}>
                        {leave.leaveType}
                      </span>
                    </td>

                    <td>
                      <div className="admin-duration-cell">
                        <span className="admin-days-pill">
                          {days.workingDays > 0
                            ? `${days.workingDays} ${days.workingDays === 1 ? "work day" : "work days"}`
                            : `${days.calendarDays} days (weekend)`}
                        </span>
                        {days.weekendDays > 0 && days.workingDays > 0 && (
                          <small style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>
                            ({days.calendarDays} cal. days)
                          </small>
                        )}
                        <span className="admin-date-range">
                          {leave.fromDate} → {leave.toDate}
                        </span>
                      </div>
                    </td>

                    <td className="admin-reason-cell" title={leave.reason}>
                      {leave.reason}
                    </td>

                    <td>
                      <span className={`admin-status-pill ${statusLower}`}>
                        <span className="admin-dot"></span>
                        {leave.status}
                      </span>
                      {leave.status === "REJECTED" && leave.rejectionReason && (
                        <small style={{ display: "block", fontSize: "11px", color: "#b91c1c", marginTop: "4px" }}>
                          Reason: {leave.rejectionReason}
                        </small>
                      )}
                    </td>

                    <td className="admin-actions-cell">
                      {isActionLoading ? (
                        <div className="admin-action-loading">
                          <span className="action-spinner"></span>
                          <span>Processing...</span>
                        </div>
                      ) : leave.status === "PENDING" ? (
                        <div className="admin-action-btn-pair">
                          <button
                            className="btn-approve"
                            title="Approve this application"
                            onClick={() => promptStatusUpdate(leave.id, "APPROVED", leave.employeeName)}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="20 6 9 17 4 12"></polyline>
                            </svg>
                            <span>Approve</span>
                          </button>

                          <button
                            className="btn-reject"
                            title="Reject this application"
                            onClick={() => promptStatusUpdate(leave.id, "REJECTED", leave.employeeName)}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                              <line x1="18" y1="6" x2="6" y2="18"></line>
                              <line x1="6" y1="6" x2="18" y2="18"></line>
                            </svg>
                            <span>Reject</span>
                          </button>
                        </div>
                      ) : (
                        <div className="action-completed-tag">
                          <span className="completed-check">✓</span>
                          <span>{leave.status === "APPROVED" ? "Approved" : "Rejected"}</span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 6. Admin Decision Confirmation Modal */}
      {confirmModal.show && (
        <div className="modal-screen-backdrop" onClick={() => setConfirmModal({ show: false, id: null, newStatus: null, employeeName: null })}>
          <div className="modal-dialog-panel confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className={`confirm-icon-box ${confirmModal.newStatus === "APPROVED" ? "success" : "danger"}`}>
              {confirmModal.newStatus === "APPROVED" ? (
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
              ) : (
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"></line>
                  <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              )}
            </div>

            <h3>
              {confirmModal.newStatus === "APPROVED" ? "Approve Leave Request?" : "Reject Leave Request?"}
            </h3>

            <p>
              Are you sure you want to mark leave request <strong>#{confirmModal.id}</strong> for <strong>{confirmModal.employeeName}</strong> as <strong>{confirmModal.newStatus}</strong>?
            </p>

            {confirmModal.newStatus === "REJECTED" && (
              <div style={{ textAlign: "left", marginBottom: "14px" }}>
                <label htmlFor="admin-rejection-reason" style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "4px", color: "#334155" }}>
                  Rejection Reason (Optional)
                </label>
                <textarea
                  id="admin-rejection-reason"
                  rows={3}
                  maxLength={500}
                  value={confirmModal.rejectionReason}
                  onChange={(e) => setConfirmModal((prev) => ({ ...prev, rejectionReason: e.target.value }))}
                  placeholder="Provide reason for the employee..."
                  style={{ width: "100%", padding: "8px 10px", borderRadius: "8px", border: "1.5px solid #cbd5e1", boxSizing: "border-box", resize: "vertical" }}
                />
              </div>
            )}

            <div className="confirm-actions-row">
              <button
                type="button"
                className="confirm-back-btn"
                onClick={() => setConfirmModal({ show: false, id: null, newStatus: null, employeeName: null, rejectionReason: "" })}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`confirm-decision-btn ${confirmModal.newStatus === "APPROVED" ? "approve-btn" : "reject-btn"}`}
                onClick={executeStatusUpdate}
              >
                Yes, {confirmModal.newStatus}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default AdminLeaveManagement;
