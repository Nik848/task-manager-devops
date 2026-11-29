import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Tasks and raw data
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // UI state
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dueFilter, setDueFilter] = useState("all");
  const [sortBy, setSortBy] = useState("smart");
  const [viewMode, setViewMode] = useState("list"); // 'list' | 'grid'
  const [openMenuId, setOpenMenuId] = useState(null);

  // Quick add input
  const [quickTitle, setQuickTitle] = useState("");

  // Admin user list for task assignment
  const [userList, setUserList] = useState([]);
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(null);
  const [adminStatusFilter, setAdminStatusFilter] = useState("all");

  // Create Task Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: "",
    description: "",
    category: "Operations",
    priority: "Medium",
    dueDate: new Date(Date.now() + 86400000).toISOString().split("T")[0],
    status: "Pending",
  });

  // Edit / Details Drawer
  const [activeDrawerTask, setActiveDrawerTask] = useState(null);
  const [drawerForm, setDrawerForm] = useState({
    title: "",
    description: "",
    category: "Operations",
    priority: "Medium",
    dueDate: "",
    status: "Pending",
    notes: "",
    assigneeId: "",
  });

  // Delete modal
  const [deleteModalTaskId, setDeleteModalTaskId] = useState(null);

  // Toast notification
  const [toastMessage, setToastMessage] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimeoutRef = useRef(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setToastVisible(true);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setToastVisible(false);
    }, 2500);
  };

  const getInitials = (name) => {
    if (!name) return "U";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  // Convert DB tasks to Stitch format
  const mapFromDb = (dbTask) => {
    // Map status: todo -> Pending, in_progress -> In Progress, done -> Completed
    let st = "Pending";
    if (dbTask.status === "in_progress") st = "In Progress";
    else if (dbTask.status === "done") st = "Completed";

    // Map priority: low -> Low, medium -> Medium, high -> High
    let pr = "Medium";
    if (dbTask.priority === "low") pr = "Low";
    else if (dbTask.priority === "high") pr = "High";
    else if (dbTask.priority === "urgent") pr = "Urgent";

    const due = dbTask.dueDate ? dbTask.dueDate.split("T")[0] : "";
    const created = dbTask.createdAt ? dbTask.createdAt.split("T")[0] : "2026-11-26";
    const updated = dbTask.updatedAt ? dbTask.updatedAt.split("T")[0] : created;

    const isAdminUser = user?.role === "admin";
    // Check if task was assigned by an admin to someone else
    const isAdminAssigned = Boolean(
      dbTask.isAdmin ||
      dbTask.assignedByAdmin ||
      (dbTask.creatorRole === "admin" && dbTask.assigneeId && dbTask.assigneeId !== dbTask.createdBy) ||
      (isAdminUser && dbTask.createdBy === user?.id && dbTask.assigneeId && dbTask.assigneeId !== user?.id) ||
      (!isAdminUser && dbTask.creatorRole === "admin" && dbTask.createdBy !== user?.id)
    );

    const assignerName = dbTask.creatorName || (dbTask.createdBy === user?.id ? (user?.name || "Marcus Chen") : "Admin");
    const assigneeName = dbTask.assigneeName || (dbTask.assigneeId === user?.id ? (user?.name || "You") : "Unassigned");

    return {
      id: dbTask.id,
      title: dbTask.title || "",
      description: dbTask.description || "",
      category: dbTask.category || "Operations",
      priority: pr,
      dueDate: due,
      status: st,
      isAdmin: isAdminAssigned,
      assignedBy: assignerName,
      creatorRole: dbTask.creatorRole,
      createdBy: dbTask.createdBy,
      assigneeId: dbTask.assigneeId,
      assigneeName: assigneeName,
      assigneeEmail: dbTask.assigneeEmail || "",
      notes: dbTask.notes || "",
      createdAt: created,
      modifiedAt: updated,
    };
  };

  // Convert Stitch format to DB payload
  const mapToDb = (stTask) => {
    let dbStatus = "todo";
    if (stTask.status === "In Progress") dbStatus = "in_progress";
    else if (stTask.status === "Completed") dbStatus = "done";

    let dbPriority = "medium";
    if (stTask.priority === "Low") dbPriority = "low";
    else if (stTask.priority === "High" || stTask.priority === "Urgent") dbPriority = "high";

    return {
      title: stTask.title,
      description: stTask.description || null,
      status: dbStatus,
      priority: dbPriority,
      dueDate: stTask.dueDate || null,
      assigneeId: stTask.assigneeId !== undefined ? stTask.assigneeId : (user?.id || null),
    };
  };

  const loadData = async () => {
    try {
      const res = await api.get("/api/tasks");
      const mapped = (res.tasks || []).map(mapFromDb);
      setTasks(mapped);

      if (user?.role === "admin") {
        try {
          const uRes = await api.get("/api/users");
          setUserList(uRes.users || []);
        } catch (uErr) {
          console.error("Failed to load users for assignment:", uErr);
        }
      }
    } catch (err) {
      setError(err.message || "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const handleOutsideClick = () => setOpenMenuId(null);
    window.addEventListener("click", handleOutsideClick);
    return () => window.removeEventListener("click", handleOutsideClick);
  }, []);

  // Dynamic date helpers
  const now = new Date();
  const TODAY = now.toISOString().split("T")[0];
  const tomorrowDate = new Date(now);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const TOMORROW = tomorrowDate.toISOString().split("T")[0];

  const fullDateFormatted = now.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const headerDateFormatted = now.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  const isOverdue = (task) => {
    return task.status !== "Completed" && task.status !== "Postponed" && task.dueDate && task.dueDate < TODAY;
  };

  const getDisplayStatus = (task) => {
    return isOverdue(task) ? "Overdue" : task.status;
  };

  const formatDueDate = (dateStr) => {
    if (!dateStr) return "No Due Date";
    if (dateStr === TODAY) return "Due Today";
    if (dateStr === TOMORROW) return "Tomorrow";
    try {
      const d = new Date(dateStr + "T00:00:00");
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    } catch {
      return dateStr;
    }
  };

  const getPriorityDotClass = (priority) => {
    if (priority === "Urgent") return "bg-error-dot";
    if (priority === "High") return "bg-warning-dot";
    if (priority === "Medium") return "bg-apple-blue";
    return "bg-light-on-surface-subtle";
  };

  const renderStatusBadge = (status) => {
    if (status === "Completed") {
      return (
        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-sm bg-success-bg text-success-text font-label text-label-md whitespace-nowrap">
          Completed
        </span>
      );
    }
    if (status === "Overdue") {
      return (
        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-sm bg-error-bg text-error-text font-label text-label-md whitespace-nowrap">
          Overdue
        </span>
      );
    }
    if (status === "In Progress") {
      return (
        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-sm bg-primary-tint text-primary-text font-label text-label-md whitespace-nowrap">
          In Progress
        </span>
      );
    }
    if (status === "Postponed") {
      return (
        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-sm bg-warning-bg text-warning-text font-label text-label-md whitespace-nowrap">
          Postponed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-sm bg-light-surface-hover text-light-on-surface-subtle font-label text-label-md whitespace-nowrap">
        Pending
      </span>
    );
  };

  // Actions
  const toggleTaskComplete = async (taskId, e) => {
    if (e) e.stopPropagation();
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const nextStatus = task.status === "Completed" ? "Pending" : "Completed";
    const updated = { ...task, status: nextStatus, modifiedAt: TODAY };

    setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
    showToast(nextStatus === "Completed" ? "Task marked as completed" : "Task reopened");

    try {
      await api.put(`/api/tasks/${taskId}`, mapToDb(updated));
    } catch (err) {
      showToast("Sync error: " + err.message);
      loadData();
    }
  };

  const setTaskStatus = async (taskId, newStatus) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const updated = { ...task, status: newStatus, modifiedAt: TODAY };
    setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
    setOpenMenuId(null);
    showToast(`Status updated to ${newStatus}`);

    try {
      await api.put(`/api/tasks/${taskId}`, mapToDb(updated));
    } catch (err) {
      showToast("Sync error: " + err.message);
      loadData();
    }
  };

  const postponeTask = async (taskId) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const updated = { ...task, status: "Postponed", dueDate: "2026-12-03", modifiedAt: TODAY };
    setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
    setOpenMenuId(null);
    showToast("Task postponed to Dec 3");

    try {
      await api.put(`/api/tasks/${taskId}`, mapToDb(updated));
    } catch (err) {
      showToast("Sync error: " + err.message);
      loadData();
    }
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;

    const isAdminUser = user?.role === "admin";
    const targetAssigneeId = (isAdminUser && selectedEmployeeId) ? selectedEmployeeId : (user?.id || null);
    const targetAssignee = (isAdminUser && selectedEmployeeId) ? userList.find((u) => u.id === selectedEmployeeId) : user;

    const optimistic = {
      id: "temp-" + Date.now(),
      title,
      description: "Added via quick add.",
      category: "Operations",
      priority: "Medium",
      dueDate: TODAY,
      status: "Pending",
      isAdmin: Boolean(isAdminUser && selectedEmployeeId && selectedEmployeeId !== user?.id),
      assignedBy: user?.name || "Admin",
      createdBy: user?.id,
      assigneeId: targetAssigneeId,
      assigneeName: targetAssignee?.name || (user?.name || "Marcus Chen"),
      assigneeEmail: targetAssignee?.email || "",
      notes: "",
      createdAt: TODAY,
      modifiedAt: TODAY,
    };

    setTasks((prev) => [optimistic, ...prev]);
    setQuickTitle("");
    showToast(targetAssigneeId !== user?.id ? `Task assigned to ${targetAssignee?.name || "employee"}` : "Task added to list");

    try {
      const res = await api.post("/api/tasks", {
        title,
        description: "Added via quick add.",
        priority: "medium",
        status: "todo",
        dueDate: TODAY,
        assigneeId: targetAssigneeId,
      });
      if (res.task) {
        setTasks((prev) => prev.map((t) => (t.id === optimistic.id ? mapFromDb(res.task) : t)));
      }
    } catch (err) {
      showToast("Failed to save: " + err.message);
      loadData();
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!createForm.title.trim()) return;

    const isAdminUser = user?.role === "admin";

    // For Admin: Handle assignment to users
    if (isAdminUser) {
      if (selectedAssigneeIds.length === 0) {
        showToast("Select at least one employee or assign to yourself");
        return;
      }

      setCreateModalOpen(false);
      showToast(`Assigning task to ${selectedAssigneeIds.length} recipient${selectedAssigneeIds.length > 1 ? "s" : ""}...`);

      try {
        await api.post("/api/tasks", {
          title: createForm.title.trim(),
          description: createForm.description.trim() || null,
          category: createForm.category.trim() || "Operations",
          priority: createForm.priority.toLowerCase(),
          dueDate: createForm.dueDate || null,
          status: createForm.status === "Completed" ? "done" : createForm.status === "In Progress" ? "in_progress" : "todo",
          assigneeIds: selectedAssigneeIds,
        });
        showToast("Task assignment created successfully");
        await loadData();
      } catch (err) {
        showToast("Failed to create assignment: " + err.message);
        loadData();
      }
      return;
    }

    // For Regular User: Personal task creation
    const optimistic = {
      id: "temp-" + Date.now(),
      title: createForm.title.trim(),
      description: createForm.description.trim() || "No description provided.",
      category: createForm.category.trim() || "Product",
      priority: createForm.priority,
      dueDate: createForm.dueDate || TODAY,
      status: createForm.status,
      isAdmin: false,
      assigneeId: user?.id,
      notes: "",
      createdAt: TODAY,
      modifiedAt: TODAY,
    };

    setTasks((prev) => [optimistic, ...prev]);
    setCreateModalOpen(false);
    showToast("New task created");

    try {
      const res = await api.post("/api/tasks", mapToDb(optimistic));
      if (res.task) {
        setTasks((prev) => prev.map((t) => (t.id === optimistic.id ? mapFromDb(res.task) : t)));
      }
    } catch (err) {
      showToast("Failed to create task: " + err.message);
      loadData();
    }
  };

  const openDrawer = (task) => {
    setActiveDrawerTask(task);
    setDrawerForm({
      title: task.title,
      description: task.description || "",
      category: task.category || "Operations",
      priority: task.priority || "Medium",
      dueDate: task.dueDate || "",
      status: task.status || "Pending",
      notes: task.notes || "",
      assigneeId: task.assigneeId || user?.id || "",
    });
    setOpenMenuId(null);
  };

  const closeDrawer = () => {
    setActiveDrawerTask(null);
  };

  const saveDrawerChanges = async (e) => {
    e.preventDefault();
    if (!activeDrawerTask) return;

    const isAdminUser = user?.role === "admin";
    const canEditCore = isAdminUser || !activeDrawerTask.isAdmin;

    const assignedUser = userList.find((u) => u.id === drawerForm.assigneeId);
    const newAssigneeName = assignedUser
      ? assignedUser.name
      : drawerForm.assigneeId === user?.id
      ? (user?.name || "You")
      : activeDrawerTask.assigneeName;

    const updated = {
      ...activeDrawerTask,
      ...(canEditCore
        ? {
            title: drawerForm.title.trim(),
            description: drawerForm.description.trim(),
            category: drawerForm.category.trim() || "Operations",
            priority: drawerForm.priority,
            dueDate: drawerForm.dueDate,
            assigneeId: drawerForm.assigneeId || activeDrawerTask.assigneeId,
            assigneeName: newAssigneeName,
          }
        : {}),
      status: drawerForm.status,
      notes: drawerForm.notes.trim(),
      modifiedAt: TODAY,
    };

    setTasks((prev) => prev.map((t) => (t.id === activeDrawerTask.id ? updated : t)));
    closeDrawer();
    showToast("Changes saved");

    try {
      await api.put(`/api/tasks/${activeDrawerTask.id}`, mapToDb(updated));
    } catch (err) {
      showToast("Sync error: " + err.message);
      loadData();
    }
  };

  const confirmDeleteTask = async () => {
    if (!deleteModalTaskId) return;
    const idToDelete = deleteModalTaskId;
    setTasks((prev) => prev.filter((t) => t.id !== idToDelete));
    setDeleteModalTaskId(null);
    showToast("Task deleted");

    try {
      await api.delete(`/api/tasks/${idToDelete}`);
    } catch (err) {
      showToast("Delete failed: " + err.message);
      loadData();
    }
  };

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const filterByNav = (target) => {
    if (target === "Completed" || target === "Postponed") {
      setStatusFilter(target);
      scrollToSection("tasks-section");
    } else if (target === "my-tasks" || target === "tasks") {
      setStatusFilter("all");
      setSelectedEmployeeId(null);
      scrollToSection("tasks-section");
    } else if (target === "admin-only") {
      scrollToSection("admin-assigned-section");
    }
  };

  // Role-aware Task Partitioning
  const isAdminUser = user?.role === "admin";

  // 1. "Assigned by Admin" list:
  // For admin: all tasks the admin has assigned to other team members
  // For user: tasks assigned to this user by an admin
  const adminAssignedTasks = isAdminUser
    ? tasks.filter((t) => t.assigneeId && t.assigneeId !== user?.id)
    : tasks.filter((t) => t.isAdmin);

  // Selected employee for admin detail inspection
  const selectedEmployee = isAdminUser && selectedEmployeeId ? userList.find((u) => u.id === selectedEmployeeId) : null;

  // 2. "Tasks" list:
  // For admin:
  //   - Default (selectedEmployeeId === null): ONLY personal tasks the admin assigned to himself
  //   - If an employee is selected: ALL tasks of that employee (both admin-assigned and personal)
  // For user: user's personal / self-assigned tasks
  const sectionTasks = isAdminUser
    ? (selectedEmployeeId
        ? tasks.filter((t) => t.assigneeId === selectedEmployeeId || t.createdBy === selectedEmployeeId)
        : tasks.filter((t) => (!t.assigneeId || t.assigneeId === user?.id) && (t.createdBy === user?.id || !t.createdBy)))
    : tasks.filter((t) => !t.isAdmin || t.createdBy === user?.id);

  // Stats for Admin vs Normal user
  const adminAssignedTotal = adminAssignedTasks.length;
  const adminAssignedCompleted = adminAssignedTasks.filter((t) => t.status === "Completed").length;
  const adminAssignedPending = adminAssignedTotal - adminAssignedCompleted;
  const adminAssignedOverdue = adminAssignedTasks.filter((t) => isOverdue(t)).length;
  const adminCompletionRate = adminAssignedTotal
    ? Math.round((adminAssignedCompleted / adminAssignedTotal) * 100)
    : 0;

  // General Calculations
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "Completed").length;
  const overdue = tasks.filter((t) => isOverdue(t)).length;
  const pending = tasks.filter((t) => getDisplayStatus(t) === "Pending").length;
  const inProgress = tasks.filter((t) => getDisplayStatus(t) === "In Progress").length;
  const postponed = tasks.filter((t) => getDisplayStatus(t) === "Postponed").length;
  const adminTasksCount = adminAssignedTasks.length;
  const tasksSectionCount = sectionTasks.length;
  const myTasksCount = sectionTasks.length;

  const adminTasks = adminAssignedTasks;

  // Filter Assigned by Admin list
  let filteredAdminTasks = [...adminAssignedTasks];
  if (adminStatusFilter !== "all") {
    filteredAdminTasks = filteredAdminTasks.filter((t) => getDisplayStatus(t) === adminStatusFilter);
  }
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    filteredAdminTasks = filteredAdminTasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.assigneeName && t.assigneeName.toLowerCase().includes(q))
    );
  }

  // Helper for Admin Employee Overview
  const getEmployeeStats = (empId) => {
    const empTasks = adminAssignedTasks.filter((t) => t.assigneeId === empId);
    const empAllTasks = tasks.filter((t) => t.assigneeId === empId || t.createdBy === empId);
    const assigned = empTasks.length;
    const completedCount = empTasks.filter((t) => t.status === "Completed").length;
    const overdueCount = empTasks.filter((t) => isOverdue(t)).length;
    const pendingCount = assigned - completedCount;
    const rate = assigned ? Math.round((completedCount / assigned) * 100) : 0;
    return { assigned, totalAll: empAllTasks.length, completed: completedCount, pending: pendingCount, overdue: overdueCount, rate };
  };

  // Filter Tasks list
  let filteredMyTasks = [...sectionTasks];
  if (searchQuery.trim()) {
    const q = searchQuery.toLowerCase();
    filteredMyTasks = filteredMyTasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
    );
  }
  if (statusFilter !== "all") {
    filteredMyTasks = filteredMyTasks.filter((t) => getDisplayStatus(t) === statusFilter);
  }
  if (priorityFilter !== "all") {
    filteredMyTasks = filteredMyTasks.filter((t) => t.priority === priorityFilter);
  }
  if (categoryFilter !== "all") {
    filteredMyTasks = filteredMyTasks.filter((t) => t.category === categoryFilter);
  }
  if (dueFilter === "overdue") {
    filteredMyTasks = filteredMyTasks.filter((t) => isOverdue(t));
  } else if (dueFilter === "today") {
    filteredMyTasks = filteredMyTasks.filter((t) => t.dueDate === TODAY);
  } else if (dueFilter === "week") {
    filteredMyTasks = filteredMyTasks.filter((t) => t.dueDate >= TODAY && t.dueDate <= "2026-12-06");
  }

  const pWeight = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
  filteredMyTasks.sort((a, b) => {
    if (sortBy === "smart") {
      const aDone = a.status === "Completed" ? 1 : 0;
      const bDone = b.status === "Completed" ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const aOver = isOverdue(a) ? 0 : 1;
      const bOver = isOverdue(b) ? 0 : 1;
      if (aOver !== bOver) return aOver - bOver;
      if (pWeight[a.priority] !== pWeight[b.priority]) return pWeight[a.priority] - pWeight[b.priority];
      return (a.dueDate || "").localeCompare(b.dueDate || "");
    }
    if (sortBy === "due") return (a.dueDate || "").localeCompare(b.dueDate || "");
    if (sortBy === "priority") return pWeight[a.priority] - pWeight[b.priority];
    if (sortBy === "created") return (b.createdAt || "").localeCompare(a.createdAt || "");
    if (sortBy === "alpha") return a.title.localeCompare(b.title);
    return 0;
  });

  const categories = [...new Set(tasks.map((t) => t.category).filter(Boolean))];

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased selection:bg-primary-tint selection:text-primary-text min-h-screen">
      <div className="min-h-screen flex flex-col lg:flex-row">
        {/* Mobile/Tablet Sidebar Backdrop */}
        {mobileSidebarOpen && (
          <div
            id="sidebar-backdrop"
            className="fixed inset-0 bg-light-on-surface/20 z-30 lg:hidden"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        {/* Left Sidebar */}
        <aside
          id="app-sidebar"
          className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-60 bg-light-surface-card border-r border-border-subtle flex flex-col justify-between px-gutter-lg py-gutter-xl transition-transform duration-surface-enter ease-surface-enter ${
            mobileSidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          }`}
        >
          <div className="flex flex-col gap-gutter-xl overflow-y-auto">
            {/* Brand Logo */}
            <div className="flex items-center justify-between px-gutter-sm">
              <div className="flex items-center gap-gutter-md">
                <div className={`w-8 h-8 rounded ${isAdminUser ? "bg-admin-indigo" : "bg-primary"} flex items-center justify-center text-on-primary`}>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {isAdminUser ? "admin_panel_settings" : "check_circle"}
                  </span>
                </div>
                <div className="flex items-center gap-gutter-xs">
                  <span data-design-text-token="title-md" className="font-title text-title-md text-light-on-surface tracking-tight">
                    Clarity
                  </span>
                  {isAdminUser && (
                    <span className="px-1.5 py-0.5 rounded-sm bg-admin-tint text-admin-text font-label text-label-sm font-semibold">
                      ADMIN
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close sidebar"
                onClick={() => setMobileSidebarOpen(false)}
                className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-subtle hover:bg-light-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            {/* Navigation */}
            <nav aria-label="Main menu" className="flex flex-col gap-gutter-lg">
              {/* Overview Group */}
              <div className="flex flex-col gap-gutter-xs">
                <span className="px-gutter-md font-label text-label-sm text-light-on-surface-subtle uppercase tracking-wider">
                  Overview
                </span>
                <ul className="flex flex-col gap-gutter-xs">
                  <li>
                    <a
                      href="#dashboard"
                      onClick={() => {
                        scrollToSection("dashboard-top");
                        setMobileSidebarOpen(false);
                      }}
                      className="flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded bg-primary-tint text-primary-text transition-colors duration-state-change ease-state-change"
                    >
                      <span className="flex items-center gap-gutter-md min-w-0">
                        <span className="material-symbols-outlined text-[18px] text-apple-blue flex-shrink-0" aria-hidden="true">
                          dashboard
                        </span>
                        <span className="font-label text-label-lg truncate">Dashboard</span>
                      </span>
                    </a>
                  </li>
                </ul>
              </div>

              {/* Task Management Group */}
              <div className="flex flex-col gap-gutter-xs">
                <span className="px-gutter-md font-label text-label-sm text-light-on-surface-subtle uppercase tracking-wider">
                  Task Management
                </span>
                <ul className="flex flex-col gap-gutter-xs">
                  <li>
                    <a
                      href="#admin-assigned"
                      onClick={(e) => {
                        e.preventDefault();
                        scrollToSection("admin-assigned-section");
                        setMobileSidebarOpen(false);
                      }}
                      className="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded text-light-on-surface-subtle hover:text-light-on-surface hover:bg-light-surface-hover transition-colors duration-state-change ease-state-change"
                    >
                      <span className="flex items-center gap-gutter-md min-w-0">
                        <span className="material-symbols-outlined text-[18px] text-admin-indigo flex-shrink-0" aria-hidden="true">
                          assignment_ind
                        </span>
                        <span className="font-label text-label-lg truncate">
                          {isAdminUser ? "Assigned Tasks" : "Admin Assigned"}
                        </span>
                      </span>
                      <span className="font-label text-label-md text-admin-text bg-admin-tint px-gutter-sm py-0.5 rounded-sm tabular-nums flex-shrink-0">
                        {adminTasksCount}
                      </span>
                    </a>
                  </li>
                  {isAdminUser && (
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAssigneeIds([]);
                          setCreateModalOpen(true);
                          setMobileSidebarOpen(false);
                        }}
                        className="w-full flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded text-light-on-surface-subtle hover:text-light-on-surface hover:bg-light-surface-hover transition-colors duration-state-change ease-state-change text-left"
                      >
                        <span className="material-symbols-outlined text-[18px] text-admin-indigo flex-shrink-0" aria-hidden="true">
                          add_task
                        </span>
                        <span className="font-label text-label-lg truncate">Create Assignment</span>
                      </button>
                    </li>
                  )}
                  <li>
                    <a
                      href="#tasks"
                      onClick={(e) => {
                        e.preventDefault();
                        filterByNav("tasks");
                        setMobileSidebarOpen(false);
                      }}
                      className="flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded text-light-on-surface-subtle hover:text-light-on-surface hover:bg-light-surface-hover transition-colors duration-state-change ease-state-change"
                    >
                      <span className="flex items-center gap-gutter-md min-w-0">
                        <span className="material-symbols-outlined text-[18px] flex-shrink-0" aria-hidden="true">
                          task_alt
                        </span>
                        <span className="font-label text-label-lg truncate">Tasks</span>
                      </span>
                      <span className="font-label text-label-md text-light-on-surface-subtle tabular-nums flex-shrink-0">
                        {tasksSectionCount}
                      </span>
                    </a>
                  </li>
                  <li>
                    <a
                      href="#completed"
                      onClick={(e) => {
                        e.preventDefault();
                        if (isAdminUser) {
                          setAdminStatusFilter("Completed");
                          scrollToSection("admin-assigned-section");
                        } else {
                          filterByNav("Completed");
                        }
                        setMobileSidebarOpen(false);
                      }}
                      className="flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded text-light-on-surface-subtle hover:text-light-on-surface hover:bg-light-surface-hover transition-colors duration-state-change ease-state-change"
                    >
                      <span className="flex items-center gap-gutter-md min-w-0">
                        <span className="material-symbols-outlined text-[18px] flex-shrink-0" aria-hidden="true">
                          done_all
                        </span>
                        <span className="font-label text-label-lg truncate">Completed Tasks</span>
                      </span>
                    </a>
                  </li>
                  {isAdminUser && adminAssignedOverdue > 0 && (
                    <li>
                      <a
                        href="#overdue"
                        onClick={(e) => {
                          e.preventDefault();
                          setAdminStatusFilter("Overdue");
                          scrollToSection("admin-assigned-section");
                          setMobileSidebarOpen(false);
                        }}
                        className="flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded text-error-text hover:bg-error-bg transition-colors duration-state-change ease-state-change"
                      >
                        <span className="flex items-center gap-gutter-md min-w-0">
                          <span className="material-symbols-outlined text-[18px] flex-shrink-0" aria-hidden="true">
                            event_busy
                          </span>
                          <span className="font-label text-label-lg truncate">Overdue Tasks</span>
                        </span>
                        <span className="font-label text-label-md text-error-text bg-error-bg px-gutter-sm py-0.5 rounded-sm tabular-nums flex-shrink-0">
                          {adminAssignedOverdue}
                        </span>
                      </a>
                    </li>
                  )}
                </ul>
              </div>

              {/* People Management Group for Admin */}
              {isAdminUser && (
                <div className="flex flex-col gap-gutter-xs">
                  <span className="px-gutter-md font-label text-label-sm text-light-on-surface-subtle uppercase tracking-wider">
                    People Management
                  </span>
                  <ul className="flex flex-col gap-gutter-xs">
                    <li>
                      <a
                        href="/users"
                        onClick={(e) => {
                          e.preventDefault();
                          navigate("/users");
                        }}
                        className="flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded text-light-on-surface-subtle hover:text-light-on-surface hover:bg-light-surface-hover transition-colors duration-state-change ease-state-change"
                      >
                        <span className="flex items-center gap-gutter-md min-w-0">
                          <span className="material-symbols-outlined text-[18px] flex-shrink-0" aria-hidden="true">
                            group
                          </span>
                          <span className="font-label text-label-lg truncate">Employees</span>
                        </span>
                        <span className="font-label text-label-md text-light-on-surface-subtle tabular-nums flex-shrink-0">
                          {userList.length}
                        </span>
                      </a>
                    </li>
                  </ul>
                </div>
              )}
            </nav>
          </div>

          {/* Bottom Settings & User Profile */}
          <div className="flex flex-col gap-gutter-md pt-gutter-lg border-t border-border-subtle">
            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/login");
              }}
              className="flex items-center gap-gutter-md px-gutter-md py-gutter-sm rounded text-light-on-surface-subtle hover:text-error-text hover:bg-light-surface-hover transition-colors duration-state-change ease-state-change text-left"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                logout
              </span>
              <span className="font-label text-label-lg">Sign Out</span>
            </button>

            <div className="flex items-center gap-gutter-md px-gutter-sm py-gutter-xs">
              <div className="w-9 h-9 rounded-full bg-light-surface-hover border border-border-subtle flex items-center justify-center text-light-on-surface-subtle flex-shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  person
                </span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-label text-label-lg text-light-on-surface truncate">
                  {user?.name || "User"}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-subtle truncate capitalize">
                  {user?.role ? `${user.role} Member` : "Team Member"}
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content Shell */}
        <div id="dashboard-top" className="flex-1 flex flex-col min-w-0">
          {/* Minimal Top Header */}
          <header className="sticky top-0 z-20 bg-light-surface border-b border-border-subtle px-gutter-lg sm:px-gutter-xl lg:px-page-margin py-gutter-md">
            <div className="max-w-7xl mx-auto flex items-center justify-between gap-gutter-lg">
              <div className="flex items-center gap-gutter-md min-w-0">
                <button
                  type="button"
                  aria-label="Open menu"
                  onClick={() => setMobileSidebarOpen(true)}
                  className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded bg-light-surface-card border border-border-subtle text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    menu
                  </span>
                </button>
                <div className="flex items-baseline gap-gutter-md min-w-0">
                  <h1 className="font-title text-title-md text-light-on-surface">
                    {isAdminUser ? "Admin Dashboard" : "Dashboard"}
                  </h1>
                  <span className="hidden sm:inline text-border-strong">/</span>
                  <span className="hidden sm:inline font-body text-body-sm text-light-on-surface-subtle tabular-nums">
                    {headerDateFormatted}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-gutter-md">
                {/* Global Search */}
                <div className="relative hidden md:block w-72">
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-surface-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    placeholder={isAdminUser ? "Search employees or assignments..." : "Search tasks..."}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 rounded bg-light-surface-card border border-border-subtle font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                  />
                </div>

                {/* Prominent + Assign Task / New Task Button */}
                <button
                  type="button"
                  onClick={() => {
                    if (isAdminUser) {
                      setSelectedAssigneeIds([]);
                    }
                    setCreateModalOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-text transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue focus-visible:ring-offset-2"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {isAdminUser ? "assignment_add" : "add"}
                  </span>
                  <span className="font-label text-label-lg whitespace-nowrap">
                    {isAdminUser ? "Assign Task" : "New Task"}
                  </span>
                </button>
              </div>
            </div>
          </header>

          {/* Main Workspace */}
          <main className="flex-1 px-gutter-lg sm:px-gutter-xl lg:px-page-margin pt-gutter-xl pb-24">
            <div className="max-w-7xl mx-auto flex flex-col gap-section">
              {/* A. Welcome Section */}
              <section aria-label="Welcome overview" className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-lg">
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <p className="font-label text-label-md text-light-on-surface-subtle uppercase tracking-wider tabular-nums">
                      {fullDateFormatted}
                    </p>
                    {isAdminUser && (
                      <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-sm bg-admin-tint text-admin-text font-label text-label-sm font-semibold">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          verified_user
                        </span>
                        ADMIN-ASSIGNED SCOPE ONLY
                      </span>
                    )}
                  </div>
                  <h2 className="font-headline text-headline-lg text-light-on-surface text-balance">
                    Good morning, {user?.name?.split(" ")[0] || "Marcus"}
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-subtle text-pretty">
                    {isAdminUser
                      ? "Here's an overview of your team's tasks and progress. Personal employee tasks remain private."
                      : "Here's your productivity overview for today."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isAdminUser) {
                      setSelectedAssigneeIds([]);
                    }
                    setCreateModalOpen(true);
                  }}
                  className="self-start sm:self-auto inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-surface-card text-light-on-surface border border-border-subtle hover:bg-light-surface-hover transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-apple-blue"
                >
                  <span className={`material-symbols-outlined text-[18px] ${isAdminUser ? "text-admin-indigo" : "text-apple-blue"}`} aria-hidden="true">
                    {isAdminUser ? "assignment_add" : "add_circle"}
                  </span>
                  <span className="font-label text-label-lg whitespace-nowrap">
                    {isAdminUser ? "Assign Task" : "Create Task"}
                  </span>
                </button>
              </section>

              {/* B. Overview Cards */}
              {isAdminUser ? (
                /* Admin 5 Compact Statistics Cards (matches Stitch Admin Screen) */
                <section aria-label="Admin overview statistics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-gutter-lg items-stretch">
                  {/* Card 1: Total Employees */}
                  <article className="h-full bg-light-surface-card border border-border-subtle rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h3 className="font-label text-label-md text-light-on-surface-subtle">Total Employees</h3>
                      <span className="material-symbols-outlined text-[18px] text-light-on-surface-subtle flex-shrink-0" aria-hidden="true">
                        group
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-display text-display-lg text-light-on-surface tabular-nums">
                        {userList.length}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-subtle">
                        {userList.filter((u) => u.isActive !== false).length} active accounts
                      </p>
                    </div>
                  </article>

                  {/* Card 2: Assigned Tasks */}
                  <article className="h-full bg-light-surface-card border border-border-subtle rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h3 className="font-label text-label-md text-light-on-surface-subtle">Assigned Tasks</h3>
                      <span className="material-symbols-outlined text-[18px] text-admin-indigo flex-shrink-0" aria-hidden="true">
                        assignment_ind
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-display text-display-lg text-light-on-surface tabular-nums">
                        {adminAssignedTotal}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-subtle">Across all team members</p>
                    </div>
                  </article>

                  {/* Card 3: Pending Tasks */}
                  <article className="h-full bg-light-surface-card border border-border-subtle rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h3 className="font-label text-label-md text-light-on-surface-subtle">Pending Tasks</h3>
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-sm bg-warning-bg text-warning-text flex-shrink-0">
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          schedule
                        </span>
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-display text-display-lg text-light-on-surface tabular-nums">
                        {adminAssignedPending}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-subtle">Incomplete assignments</p>
                    </div>
                  </article>

                  {/* Card 4: Completed Tasks */}
                  <article className="h-full bg-light-surface-card border border-border-subtle rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h3 className="font-label text-label-md text-light-on-surface-subtle">Completed Tasks</h3>
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-sm bg-success-bg text-success-text flex-shrink-0">
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          check
                        </span>
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <p className="font-display text-display-lg text-light-on-surface tabular-nums">
                          {adminAssignedCompleted}
                        </p>
                        <span className="font-label text-label-md text-success-text bg-success-bg px-gutter-sm py-0.5 rounded-sm tabular-nums whitespace-nowrap">
                          {adminCompletionRate}%
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-subtle">Completion rate</p>
                    </div>
                  </article>

                  {/* Card 5: Overdue Tasks */}
                  <article className="h-full bg-light-surface-card border border-border-subtle rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h3 className="font-label text-label-md text-light-on-surface-subtle">Overdue Tasks</h3>
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-sm bg-error-bg text-error-text flex-shrink-0">
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          priority_high
                        </span>
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-display text-display-lg text-error-text tabular-nums">
                        {adminAssignedOverdue}
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-subtle">Past due date</p>
                    </div>
                  </article>
                </section>
              ) : (
                /* Regular User Overview Cards */
                <section aria-label="Task statistics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-lg items-stretch">
                  <article className="h-full bg-light-surface-card border border-border-subtle rounded-md p-gutter-xl flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h3 className="font-label text-label-lg text-light-on-surface-subtle">Total Tasks</h3>
                      <span className="material-symbols-outlined text-[18px] text-light-on-surface-subtle" aria-hidden="true">
                        checklist
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-display text-display-lg text-light-on-surface tabular-nums">{total}</p>
                      <p className="font-body text-body-sm text-light-on-surface-subtle">Across all categories</p>
                    </div>
                  </article>

                  <article className="h-full bg-light-surface-card border border-border-subtle rounded-md p-gutter-xl flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h3 className="font-label text-label-lg text-light-on-surface-subtle">Pending Tasks</h3>
                      <span className="material-symbols-outlined text-[18px] text-apple-blue" aria-hidden="true">
                        pending_actions
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-sm">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <p className="font-display text-display-lg text-light-on-surface tabular-nums">{pending}</p>
                        <span className="font-label text-label-md text-light-on-surface-subtle tabular-nums">
                          {total ? `${Math.round((pending / total) * 100)}% of total` : "0%"}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-light-surface-hover overflow-hidden">
                        <div
                          className="h-full bg-apple-blue rounded-full transition-all duration-300"
                          style={{ width: `${total ? Math.round((pending / total) * 100) : 0}%` }}
                        />
                      </div>
                    </div>
                  </article>

                  <article className="h-full bg-light-surface-card border border-border-subtle rounded-md p-gutter-xl flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h3 className="font-label text-label-lg text-light-on-surface-subtle">Completed Tasks</h3>
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-sm bg-success-bg text-success-text">
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          check
                        </span>
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <p className="font-display text-display-lg text-light-on-surface tabular-nums">{completed}</p>
                        <span className="font-label text-label-md text-success-text bg-success-bg px-gutter-sm py-0.5 rounded-sm tabular-nums whitespace-nowrap">
                          {total ? `${Math.round((completed / total) * 100)}% done` : "0% done"}
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-subtle">Steady completion pace</p>
                    </div>
                  </article>

                  <article className="h-full bg-light-surface-card border border-border-subtle rounded-md p-gutter-xl flex flex-col justify-between gap-gutter-md">
                    <header className="flex items-center justify-between gap-gutter-sm">
                      <h3 className="font-label text-label-lg text-light-on-surface-subtle">Overdue Tasks</h3>
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-sm bg-error-bg text-error-text">
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          priority_high
                        </span>
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-xs">
                      <p className="font-display text-display-lg text-error-text tabular-nums">{overdue}</p>
                      <p className="font-body text-body-sm text-light-on-surface-subtle">
                        {overdue === 1 ? "1 task requires attention" : `${overdue} tasks require attention`}
                      </p>
                    </div>
                  </article>
                </section>
              )}

              {/* C. Team Progress / Task Distribution Overview */}
              {isAdminUser ? (
                <>
                  {/* Team Progress Overview (Stitch Admin Screen) */}
                  <section id="team-progress-section" aria-label="Team Progress" className="bg-light-surface-card border border-border-subtle rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                      <div>
                        <h2 className="font-headline text-headline-md text-light-on-surface">Team Progress</h2>
                        <p className="font-body text-body-sm text-light-on-surface-subtle">
                          Status breakdown across administrator-assigned tasks only.
                        </p>
                      </div>
                      <span className="font-label text-label-md text-admin-text bg-admin-tint px-gutter-md py-1 rounded-sm tabular-nums">
                        {adminAssignedTotal} Total Assigned
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
                      {[
                        { label: "Total Assigned", count: adminAssignedTotal, bar: "bg-admin-indigo" },
                        { label: "Completed", count: adminAssignedCompleted, bar: "bg-success-dot" },
                        { label: "Pending", count: adminAssignedPending, bar: "bg-light-on-surface-subtle" },
                        { label: "In Progress", count: adminAssignedTasks.filter((t) => t.status === "In Progress").length, bar: "bg-apple-blue" },
                        { label: "Postponed", count: adminAssignedTasks.filter((t) => t.status === "Postponed").length, bar: "bg-warning-dot" },
                        { label: "Overdue", count: adminAssignedOverdue, bar: "bg-error-dot" },
                      ].map((item) => {
                        const pct = adminAssignedTotal ? Math.round((item.count / adminAssignedTotal) * 100) : 0;
                        return (
                          <div key={item.label} className="p-gutter-md rounded bg-light-surface border border-border-subtle flex flex-col gap-gutter-sm">
                            <div className="flex items-center justify-between gap-gutter-sm">
                              <span className="font-label text-label-md text-light-on-surface">{item.label}</span>
                              <span className="font-label text-label-md text-light-on-surface-subtle tabular-nums">
                                {item.count} ({pct}%)
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-light-surface-hover overflow-hidden">
                              <div className={`h-full ${item.bar} rounded-full transition-all duration-300`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Employee Performance Overview (Stitch Admin Screen) */}
                  <section id="employee-overview-section" aria-label="Employee Overview" className="flex flex-col gap-gutter-lg">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                      <div>
                        <h2 className="font-headline text-headline-md text-light-on-surface">Employee Overview</h2>
                        <p className="font-body text-body-sm text-light-on-surface-subtle">
                          Performance overview. Click an employee to view all their tasks (both admin-assigned and personal) in the Tasks section below.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {selectedEmployeeId && (
                          <button
                            type="button"
                            onClick={() => setSelectedEmployeeId(null)}
                            className="font-label text-label-md text-admin-text bg-admin-tint px-gutter-md py-1 rounded border border-admin-indigo/20 hover:bg-admin-tint/80 inline-flex items-center gap-1"
                          >
                            <span className="material-symbols-outlined text-[14px]">close</span>
                            Reset to Admin Tasks
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate("/users")}
                          className="font-label text-label-lg text-primary hover:underline inline-flex items-center gap-gutter-xs flex-shrink-0"
                        >
                          <span>Manage Employees</span>
                          <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                        </button>
                      </div>
                    </div>

                    <div className="bg-light-surface-card border border-border-subtle rounded-md overflow-x-auto shadow-xs">
                      <table className="w-full text-left border-collapse min-w-[720px]">
                        <thead>
                          <tr className="border-b border-border-subtle bg-light-surface">
                            <th className="px-gutter-xl py-gutter-md font-label text-label-md text-light-on-surface-subtle">Employee</th>
                            <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-subtle">Role</th>
                            <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-subtle text-right">Assigned</th>
                            <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-subtle text-right">Completed</th>
                            <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-subtle text-right">Pending</th>
                            <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-subtle text-right">Overdue</th>
                            <th className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-subtle">Completion Rate</th>
                            <th className="px-gutter-xl py-gutter-md font-label text-label-md text-light-on-surface-subtle text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                          {userList.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="px-gutter-xl py-gutter-lg text-center font-body text-body-sm text-light-on-surface-subtle">
                                Loading registered employees...
                              </td>
                            </tr>
                          ) : (
                            userList.map((emp) => {
                              const stats = getEmployeeStats(emp.id);
                              const isSelected = selectedEmployeeId === emp.id;
                              return (
                                <tr
                                  key={emp.id}
                                  onClick={() => {
                                    setSelectedEmployeeId(isSelected ? null : emp.id);
                                    scrollToSection("tasks-section");
                                  }}
                                  className={`hover:bg-light-surface-hover cursor-pointer transition-colors ${
                                    isSelected ? "bg-primary-tint/30" : ""
                                  }`}
                                >
                                  <td className="px-gutter-xl py-gutter-md">
                                    <div className="flex items-center gap-gutter-md">
                                      <div className={`w-8 h-8 rounded-full ${isSelected ? "bg-primary text-white" : "bg-admin-indigo text-white"} flex items-center justify-center font-bold text-xs flex-shrink-0`}>
                                        {getInitials(emp.name)}
                                      </div>
                                      <div className="flex flex-col min-w-0">
                                        <span className="font-title text-title-md text-light-on-surface whitespace-nowrap flex items-center gap-1.5">
                                          {emp.name}
                                          {emp.id === user?.id && <span className="text-apple-blue font-semibold text-xs ml-1">(You)</span>}
                                          {isSelected && (
                                            <span className="px-1.5 py-0.5 rounded bg-primary text-on-primary font-label text-[10px] uppercase font-bold">
                                              Active
                                            </span>
                                          )}
                                        </span>
                                        <span className="font-body text-body-sm text-light-on-surface-subtle whitespace-nowrap">
                                          {emp.email}
                                        </span>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-gutter-lg py-gutter-md font-body text-body-sm text-light-on-surface whitespace-nowrap">
                                    <span className="px-2 py-0.5 rounded text-xs uppercase font-label bg-light-surface border border-border-subtle text-light-on-surface-subtle">
                                      {emp.role}
                                    </span>
                                  </td>
                                  <td className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface text-right tabular-nums">
                                    {stats.assigned}
                                  </td>
                                  <td className="px-gutter-lg py-gutter-md font-label text-label-md text-success-text text-right tabular-nums font-semibold">
                                    {stats.completed}
                                  </td>
                                  <td className="px-gutter-lg py-gutter-md font-label text-label-md text-light-on-surface-subtle text-right tabular-nums">
                                    {stats.pending}
                                  </td>
                                  <td className={`px-gutter-lg py-gutter-md font-label text-label-md ${stats.overdue > 0 ? "text-error-text font-bold" : "text-light-on-surface-subtle"} text-right tabular-nums`}>
                                    {stats.overdue}
                                  </td>
                                  <td className="px-gutter-lg py-gutter-md">
                                    <div className="flex items-center gap-gutter-sm min-w-[120px]">
                                      <div className="flex-1 h-1.5 rounded-full bg-light-surface-hover overflow-hidden">
                                        <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${stats.rate}%` }} />
                                      </div>
                                      <span className="font-label text-label-md text-light-on-surface tabular-nums w-9 text-right font-medium">
                                        {stats.rate}%
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-gutter-xl py-gutter-md text-right">
                                    {isSelected ? (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedEmployeeId(null);
                                        }}
                                        className="px-gutter-md py-1 rounded bg-admin-tint text-admin-text font-label text-label-md font-semibold hover:bg-admin-tint/80 inline-flex items-center gap-1"
                                      >
                                        <span className="material-symbols-outlined text-[14px]">check</span>
                                        Selected
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedEmployeeId(emp.id);
                                          scrollToSection("tasks-section");
                                        }}
                                        className="px-gutter-md py-1 rounded bg-light-surface border border-border-subtle font-label text-label-md text-light-on-surface hover:bg-light-surface-card hover:border-primary inline-flex items-center gap-1"
                                      >
                                        <span className="material-symbols-outlined text-[14px]">visibility</span>
                                        View Tasks
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              ) : (
                /* Regular User Productivity Overview */
                <section id="distribution-section" aria-label="Task distribution" className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-xl items-stretch">
                  <article className="bg-light-surface-card border border-border-subtle rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
                    <header className="flex items-center justify-between gap-gutter-md">
                      <div className="min-w-0">
                        <h3 className="font-headline text-headline-md text-light-on-surface">Tasks by Status</h3>
                        <p className="font-body text-body-sm text-light-on-surface-subtle text-pretty">Distribution across workflow states</p>
                      </div>
                      <span className="font-label text-label-md text-light-on-surface-subtle tabular-nums whitespace-nowrap flex-shrink-0">
                        {total} total
                      </span>
                    </header>
                    <div className="flex flex-col gap-gutter-md">
                      {[
                        { label: "Pending", count: pending, color: "bg-light-on-surface-subtle" },
                        { label: "In Progress", count: inProgress, color: "bg-apple-blue" },
                        { label: "Completed", count: completed, color: "bg-success-dot" },
                        { label: "Postponed", count: postponed, color: "bg-warning-dot" },
                        { label: "Overdue", count: overdue, color: "bg-error-dot" },
                      ].map((row) => {
                        const pct = total ? Math.round((row.count / total) * 100) : 0;
                        return (
                          <div key={row.label} className="flex flex-col gap-gutter-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-label text-label-md text-light-on-surface">{row.label}</span>
                              <span className="font-label text-label-md text-light-on-surface-subtle tabular-nums">
                                {row.count} ({pct}%)
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-light-surface-hover overflow-hidden">
                              <div className={`h-full ${row.color} rounded-full transition-all duration-300`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </article>

                  <article className="bg-light-surface-card border border-border-subtle rounded-md p-gutter-xl flex flex-col justify-between gap-gutter-lg">
                    <header className="flex items-center justify-between gap-gutter-md">
                      <div>
                        <h3 className="font-headline text-headline-md text-light-on-surface">Tasks by Priority</h3>
                        <p className="font-body text-body-sm text-light-on-surface-subtle">Urgency breakdown and category counts</p>
                      </div>
                    </header>
                    <div className="grid grid-cols-2 gap-gutter-md">
                      {[
                        { name: "Urgent", dot: "bg-error-dot" },
                        { name: "High", dot: "bg-warning-dot" },
                        { name: "Medium", dot: "bg-apple-blue" },
                        { name: "Low", dot: "bg-light-on-surface-subtle" },
                      ].map((p) => {
                        const count = tasks.filter((t) => t.priority === p.name).length;
                        return (
                          <div key={p.name} className="p-gutter-md rounded bg-light-surface border border-border-subtle flex items-center justify-between">
                            <div className="flex items-center gap-gutter-sm">
                              <span className={`w-2 h-2 rounded-full ${p.dot}`} />
                              <span className="font-label text-label-lg text-light-on-surface">{p.name}</span>
                            </div>
                            <span className="font-title text-title-md text-light-on-surface tabular-nums">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="pt-gutter-md border-t border-border-subtle flex flex-wrap items-center gap-gutter-sm">
                      {categories.map((c) => {
                        const count = tasks.filter((t) => t.category === c).length;
                        return (
                          <span
                            key={c}
                            className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-sm bg-light-surface border border-border-subtle font-label text-label-md text-light-on-surface-subtle"
                          >
                            {c} <strong className="text-light-on-surface tabular-nums">{count}</strong>
                          </span>
                        );
                      })}
                    </div>
                  </article>
                </section>
              )}

              {/* D. Assigned by Admin Section */}
              <section id="admin-assigned-section" aria-label="Assigned by Admin" className="flex flex-col gap-gutter-lg">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
                  <div className="flex items-start sm:items-center gap-gutter-md">
                    <div className="w-8 h-8 rounded bg-admin-tint flex items-center justify-center text-admin-indigo flex-shrink-0">
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        admin_panel_settings
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <h2 className="font-headline text-headline-md text-light-on-surface whitespace-nowrap">Assigned by Admin</h2>
                        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-sm bg-admin-tint text-admin-text whitespace-nowrap">
                          <span className="font-label text-label-sm tracking-wide">
                            {isAdminUser ? `${adminAssignedTotal} ASSIGNED TO OTHERS` : "READ-ONLY"}
                          </span>
                        </span>
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-subtle text-pretty">
                        {isAdminUser
                          ? "Tasks assigned by you to other team members. Tasks completed by users are highlighted in green."
                          : "Tasks assigned by an administrator. Update status anytime; core details are locked."}
                      </p>
                    </div>
                  </div>

                  {/* Filter Toolbar for Assigned by Admin */}
                  <div className="flex items-center gap-gutter-md flex-wrap">
                    <select
                      value={adminStatusFilter}
                      onChange={(e) => setAdminStatusFilter(e.target.value)}
                      aria-label="Filter assigned tasks by status"
                      className="min-w-0 px-gutter-md py-1.5 rounded bg-light-surface-card border border-border-subtle font-label text-label-md text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                    >
                      <option value="all">All Assignments ({adminAssignedTotal})</option>
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed ({adminAssignedCompleted})</option>
                      <option value="Overdue">Overdue ({adminAssignedOverdue})</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch">
                  {filteredAdminTasks.length === 0 ? (
                    <div className="col-span-full bg-light-surface-card border border-border-subtle rounded-md p-gutter-xl text-center font-body text-body-md text-light-on-surface-subtle">
                      {isAdminUser
                        ? "No tasks assigned to other team members matching this filter. Click 'Assign Task' above to delegate tasks."
                        : "No admin-assigned tasks right now."}
                    </div>
                  ) : (
                    filteredAdminTasks.map((task) => {
                      const dispStatus = getDisplayStatus(task);
                      const isDone = task.status === "Completed";
                      return (
                        <article
                          key={task.id}
                          onClick={() => openDrawer(task)}
                          className={`h-full cursor-pointer rounded-md p-gutter-xl flex flex-col justify-between gap-gutter-md transition-all duration-state-change ease-state-change ${
                            isDone
                              ? "bg-success-bg border-2 border-success-dot/40 shadow-sm hover:border-success-dot"
                              : "bg-light-surface-card border border-border-subtle hover:border-admin-indigo hover:shadow-sm"
                          }`}
                        >
                          <div className="flex flex-col gap-gutter-sm">
                            <div className="flex items-center justify-between gap-gutter-sm">
                              {isDone ? (
                                <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-sm bg-success-dot/15 text-success-text font-label text-label-sm font-semibold">
                                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                    check_circle
                                  </span>
                                  COMPLETED BY USER
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-sm bg-admin-tint text-admin-text font-label text-label-sm">
                                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                                    assignment_ind
                                  </span>
                                  ASSIGNED TASK
                                </span>
                              )}

                              {isAdminUser ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openDrawer(task);
                                  }}
                                  className="text-light-on-surface-subtle hover:text-primary p-0.5 rounded"
                                  title="Edit or Reassign"
                                >
                                  <span className="material-symbols-outlined text-[16px]">edit</span>
                                </button>
                              ) : (
                                <span
                                  title="Read-only: Only the assigning administrator can edit core details"
                                  className="inline-flex items-center gap-gutter-xs text-light-on-surface-subtle"
                                >
                                  <span className="material-symbols-outlined text-[16px] text-admin-indigo" aria-hidden="true">
                                    lock
                                  </span>
                                </span>
                              )}
                            </div>

                            <h3
                              className={`font-title text-title-md ${
                                isDone
                                  ? "line-through text-success-text/80 decoration-success-dot/60"
                                  : "text-light-on-surface"
                              }`}
                            >
                              {task.title}
                            </h3>
                            {task.description && (
                              <p className={`font-body text-body-sm line-clamp-2 ${isDone ? "text-success-text/75" : "text-light-on-surface-subtle"}`}>
                                {task.description}
                              </p>
                            )}
                          </div>

                          <div className={`flex flex-col gap-gutter-sm pt-gutter-md border-t ${isDone ? "border-success-dot/20" : "border-border-subtle"}`}>
                            <div className="flex items-center justify-between font-body text-body-sm">
                              <span className={`font-medium ${isDone ? "text-success-text font-semibold" : "text-light-on-surface"}`}>
                                Assigned to: {task.assigneeName}
                              </span>
                              <span className={isDone ? "text-success-text/80" : "text-light-on-surface-subtle"}>
                                {task.category}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-gutter-sm">
                              <div className="flex items-center gap-gutter-sm">
                                <span className={`inline-flex items-center gap-1.5 font-label text-label-md ${isDone ? "text-success-text" : "text-light-on-surface"}`}>
                                  <span className={`w-2 h-2 rounded-full ${getPriorityDotClass(task.priority)}`} />
                                  {task.priority}
                                </span>
                                <span className={`font-label text-label-md tabular-nums ${isDone ? "text-success-text/80" : "text-light-on-surface-subtle"}`}>
                                  {formatDueDate(task.dueDate)}
                                </span>
                              </div>
                              {renderStatusBadge(dispStatus)}
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>

              {/* E. Tasks — Main Task List */}
              <section id="tasks-section" aria-label="Tasks" className="flex flex-col gap-gutter-lg">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
                  <div>
                    <div className="flex items-center gap-gutter-sm flex-wrap">
                      <h2 className="font-headline text-headline-md text-light-on-surface">Tasks</h2>
                      {isAdminUser && (
                        selectedEmployee ? (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2.5 py-0.5 rounded-sm bg-admin-tint text-admin-text font-label text-label-sm font-semibold inline-flex items-center gap-1">
                              <span className="material-symbols-outlined text-[14px]">person</span>
                              EMPLOYEE: {selectedEmployee.name.toUpperCase()} (ALL TASKS)
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelectedEmployeeId(null)}
                              className="text-xs px-2 py-0.5 rounded bg-light-surface border border-border-subtle hover:bg-light-surface-hover text-light-on-surface inline-flex items-center gap-1 font-label"
                            >
                              <span className="material-symbols-outlined text-[13px]">close</span>
                              Back to Admin Tasks
                            </button>
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded-sm bg-primary-tint text-primary-text font-label text-label-sm font-semibold">
                            ADMIN TASKS ONLY
                          </span>
                        )
                      )}
                    </div>
                    <p className="font-body text-body-sm text-light-on-surface-subtle">
                      {isAdminUser
                        ? selectedEmployee
                          ? `Showing all tasks for ${selectedEmployee.name} — both admin-assigned and personal tasks.`
                          : "Showing personal tasks for yourself only by default. Click any employee in the Employee Overview table above to view all their tasks."
                        : "Everything you need to get done."}
                    </p>
                  </div>

                  {/* Quick Add Bar */}
                  <form onSubmit={handleQuickAdd} className="flex items-center gap-gutter-sm w-full sm:w-auto">
                    <input
                      id="quick-add-input"
                      type="text"
                      placeholder={isAdminUser && selectedEmployee ? `Assign task to ${selectedEmployee.name}...` : "Quick add a task..."}
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      className="flex-1 sm:w-64 min-w-0 px-gutter-md py-1.5 rounded bg-light-surface-card border border-border-subtle font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                    />
                    <button
                      type="submit"
                      className="px-gutter-md py-1.5 rounded bg-light-surface-card border border-border-subtle font-label text-label-md text-light-on-surface hover:bg-light-surface-hover transition-colors duration-state-change ease-state-change whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      Quick Add
                    </button>
                  </form>
                </div>

                {/* Task List Toolbar */}
                <div className="bg-light-surface-card border border-border-subtle rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
                  <div className="flex flex-wrap items-center gap-gutter-sm flex-1 min-w-0">
                    {/* Admin Employee Switcher */}
                    {isAdminUser && userList.length > 0 && (
                      <select
                        value={selectedEmployeeId || "admin-default"}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedEmployeeId(val === "admin-default" ? null : val);
                        }}
                        aria-label="Filter tasks by employee"
                        className="min-w-0 max-w-full px-gutter-md py-1.5 rounded bg-light-surface border border-border-subtle font-label text-label-md text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue font-semibold"
                      >
                        <option value="admin-default">Admin Tasks (Default)</option>
                        {userList.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            Employee: {emp.name} {emp.id === user?.id ? "(You)" : ""}
                          </option>
                        ))}
                      </select>
                    )}

                    {/* Search */}
                    <div className="relative w-full sm:w-52 min-w-0">
                      <span
                        className="material-symbols-outlined text-[16px] text-light-on-surface-subtle absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      >
                        search
                      </span>
                      <input
                        type="search"
                        placeholder="Filter tasks..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                      />
                    </div>

                    {/* Status Filter */}
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      aria-label="Filter by status"
                      className="min-w-0 max-w-full px-gutter-md py-1.5 rounded bg-light-surface border border-border-subtle font-label text-label-md text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                    >
                      <option value="all">All Statuses</option>
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                      <option value="Postponed">Postponed</option>
                      <option value="Overdue">Overdue</option>
                    </select>

                    {/* Priority Filter */}
                    <select
                      value={priorityFilter}
                      onChange={(e) => setPriorityFilter(e.target.value)}
                      aria-label="Filter by priority"
                      className="min-w-0 max-w-full px-gutter-md py-1.5 rounded bg-light-surface border border-border-subtle font-label text-label-md text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                    >
                      <option value="all">All Priorities</option>
                      <option value="Urgent">Urgent</option>
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>

                    {/* Category Filter */}
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      aria-label="Filter by category"
                      className="min-w-0 max-w-full px-gutter-md py-1.5 rounded bg-light-surface border border-border-subtle font-label text-label-md text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                    >
                      <option value="all">All Categories</option>
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>

                    {/* Due Date Filter */}
                    <select
                      value={dueFilter}
                      onChange={(e) => setDueFilter(e.target.value)}
                      aria-label="Filter by due date"
                      className="min-w-0 max-w-full px-gutter-md py-1.5 rounded bg-light-surface border border-border-subtle font-label text-label-md text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                    >
                      <option value="all">Any Due Date</option>
                      <option value="overdue">Overdue</option>
                      <option value="today">Due Today</option>
                      <option value="week">This Week</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-gutter-sm">
                    {/* Sort */}
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      aria-label="Sort tasks"
                      className="min-w-0 max-w-full px-gutter-md py-1.5 rounded bg-light-surface border border-border-subtle font-label text-label-md text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                    >
                      <option value="smart">Sort: Priority & Due</option>
                      <option value="due">Sort: Due Date</option>
                      <option value="priority">Sort: Priority</option>
                      <option value="created">Sort: Creation Date</option>
                      <option value="alpha">Sort: Alphabetical</option>
                    </select>

                    {/* View Toggle */}
                    <div className="inline-flex rounded border border-border-subtle bg-light-surface p-0.5" role="group" aria-label="View mode">
                      <button
                        type="button"
                        onClick={() => setViewMode("list")}
                        aria-label="List view"
                        className={`px-2 py-1 rounded-sm ${
                          viewMode === "list"
                            ? "bg-light-surface-card text-light-on-surface border border-border-subtle"
                            : "text-light-on-surface-subtle hover:text-light-on-surface"
                        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          view_agenda
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("grid")}
                        aria-label="Grid view"
                        className={`px-2 py-1 rounded-sm ${
                          viewMode === "grid"
                            ? "bg-light-surface-card text-light-on-surface border border-border-subtle"
                            : "text-light-on-surface-subtle hover:text-light-on-surface"
                        } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          grid_view
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Task List / Grid Container */}
                {filteredMyTasks.length === 0 ? (
                  <div className="bg-light-surface-card border border-border-subtle rounded-md p-section text-center">
                    <div className="max-w-sm mx-auto flex flex-col items-center gap-gutter-sm">
                      <span className="material-symbols-outlined text-[32px] text-light-on-surface-subtle" aria-hidden="true">
                        task
                      </span>
                      <h3 className="font-title text-title-md text-light-on-surface">No matching tasks</h3>
                      <p className="font-body text-body-sm text-light-on-surface-subtle">
                        Try adjusting your filters or create a new task to get started.
                      </p>
                    </div>
                  </div>
                ) : viewMode === "grid" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
                    {filteredMyTasks.map((task) => {
                      const dispStatus = getDisplayStatus(task);
                      const isDone = task.status === "Completed";
                      return (
                        <article
                          key={task.id}
                          className={`${
                            isDone ? "bg-success-bg" : "bg-light-surface-card"
                          } border border-border-subtle hover:border-border-strong rounded-md p-gutter-xl flex flex-col justify-between gap-gutter-md transition-colors duration-state-change ease-state-change`}
                        >
                          <div className="flex items-start justify-between gap-gutter-sm">
                            <button
                              type="button"
                              onClick={(e) => toggleTaskComplete(task.id, e)}
                              aria-label="Toggle completion"
                              className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 border ${
                                isDone
                                  ? "bg-success-dot border-success-dot text-on-primary"
                                  : "border-border-strong hover:border-apple-blue"
                              } transition-colors duration-state-change`}
                            >
                              {isDone && (
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                  check
                                </span>
                              )}
                            </button>
                            <div onClick={() => openDrawer(task)} className="flex-1 min-w-0 cursor-pointer">
                              <div className="flex items-center gap-gutter-sm flex-wrap">
                                <h3
                                  className={`font-title text-title-md ${
                                    isDone ? "line-through text-light-on-surface-subtle" : "text-light-on-surface"
                                  }`}
                                >
                                  {task.title}
                                </h3>
                                {isAdminUser && selectedEmployee ? (
                                  (task.isAdmin || (task.createdBy && task.createdBy !== selectedEmployee.id) || task.creatorRole === "admin") ? (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-admin-tint text-admin-text font-label text-[10px] uppercase font-bold tracking-wider">
                                      <span className="material-symbols-outlined text-[12px]">admin_panel_settings</span>
                                      Admin Assigned
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-light-surface border border-border-subtle text-light-on-surface font-label text-[10px] uppercase font-semibold">
                                      <span className="material-symbols-outlined text-[12px]">person</span>
                                      Personal Task
                                    </span>
                                  )
                                ) : task.isAdmin ? (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-admin-tint text-admin-text font-label text-[10px] uppercase font-bold tracking-wider">
                                    <span className="material-symbols-outlined text-[12px]">admin_panel_settings</span>
                                    Admin
                                  </span>
                                ) : null}
                              </div>
                              <p className="font-body text-body-sm text-light-on-surface-subtle mt-1 line-clamp-2">
                                {task.description}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-border-subtle">
                            <div className="flex items-center gap-gutter-sm">
                              <span className="font-label text-label-md text-light-on-surface-subtle">{task.category}</span>
                              <span className={`w-1.5 h-1.5 rounded-full ${getPriorityDotClass(task.priority)}`} />
                              <span className="font-label text-label-md text-light-on-surface-subtle tabular-nums">
                                {formatDueDate(task.dueDate)}
                              </span>
                            </div>
                            {renderStatusBadge(dispStatus)}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-light-surface-card border border-border-subtle rounded-md divide-y divide-border-subtle">
                    {filteredMyTasks.map((task) => {
                      const dispStatus = getDisplayStatus(task);
                      const isDone = task.status === "Completed";
                      return (
                        <div
                          key={task.id}
                          className={`relative flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md px-gutter-xl py-gutter-lg ${
                            isDone ? "bg-success-bg" : "hover:bg-light-surface-hover"
                          } transition-colors duration-state-change ease-state-change`}
                        >
                          <div className="flex items-start sm:items-center gap-gutter-md min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={(e) => toggleTaskComplete(task.id, e)}
                              aria-label={`Mark ${task.title} as ${isDone ? "pending" : "completed"}`}
                              className={`mt-0.5 sm:mt-0 w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 border ${
                                isDone
                                  ? "bg-success-dot border-success-dot text-on-primary"
                                  : "border-border-strong bg-light-surface-card hover:border-apple-blue"
                              } transition-colors duration-state-change`}
                            >
                              {isDone && (
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                  check
                                </span>
                              )}
                            </button>
                            <div onClick={() => openDrawer(task)} className="flex flex-col min-w-0 flex-1 cursor-pointer">
                              <div className="flex items-center gap-gutter-sm flex-wrap">
                                <span
                                  className={`font-title text-title-md ${
                                    isDone ? "line-through text-light-on-surface-subtle" : "text-light-on-surface"
                                  } truncate`}
                                >
                                  {task.title}
                                </span>
                                {isAdminUser && selectedEmployee ? (
                                  (task.isAdmin || (task.createdBy && task.createdBy !== selectedEmployee.id) || task.creatorRole === "admin") ? (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-admin-tint text-admin-text font-label text-[10px] uppercase font-bold tracking-wider flex-shrink-0">
                                      <span className="material-symbols-outlined text-[12px]">admin_panel_settings</span>
                                      Admin Assigned
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-light-surface border border-border-subtle text-light-on-surface font-label text-[10px] uppercase font-semibold flex-shrink-0">
                                      <span className="material-symbols-outlined text-[12px]">person</span>
                                      Personal Task
                                    </span>
                                  )
                                ) : task.isAdmin ? (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm bg-admin-tint text-admin-text font-label text-[10px] uppercase font-bold tracking-wider flex-shrink-0">
                                    <span className="material-symbols-outlined text-[12px]">admin_panel_settings</span>
                                    Admin
                                  </span>
                                ) : null}
                              </div>
                              <span className="font-body text-body-sm text-light-on-surface-subtle truncate">
                                {task.category} · {formatDueDate(task.dueDate)} ·{" "}
                                <span className="inline-flex items-center gap-1">
                                  <span className={`inline-block w-1.5 h-1.5 rounded-full ${getPriorityDotClass(task.priority)}`} />
                                  {task.priority} Priority
                                </span>
                                {isAdminUser && selectedEmployee ? (
                                  (task.isAdmin || (task.createdBy && task.createdBy !== selectedEmployee.id) || task.creatorRole === "admin") ? (
                                    <span className="ml-1 text-admin-text font-medium">· Assigned by {task.assignedBy}</span>
                                  ) : (
                                    <span className="ml-1 text-light-on-surface-subtle font-medium">· Personal task by {selectedEmployee.name}</span>
                                  )
                                ) : task.isAdmin ? (
                                  <span className="ml-1 text-admin-text font-medium">· Assigned by {task.assignedBy}</span>
                                ) : null}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-gutter-md flex-shrink-0 pl-8 sm:pl-0">
                            {renderStatusBadge(dispStatus)}
                            <div className="relative">
                              <button
                                type="button"
                                aria-label={`Quick actions for ${task.title}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMenuId(openMenuId === task.id ? null : task.id);
                                }}
                                className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-subtle hover:text-light-on-surface hover:bg-light-surface-card transition-colors duration-state-change"
                              >
                                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                                  more_vert
                                </span>
                              </button>
                              {openMenuId === task.id && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-0 mt-1 w-48 bg-light-surface-card border border-border-subtle rounded-md py-1 z-30 shadow-lg animate-in fade-in duration-75"
                                >
                                  {isDone ? (
                                    <button
                                      type="button"
                                      onClick={() => setTaskStatus(task.id, "Pending")}
                                      className="w-full text-left px-gutter-md py-1.5 font-body text-body-sm text-light-on-surface hover:bg-light-surface-hover"
                                    >
                                      Reopen Task
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setTaskStatus(task.id, "Completed")}
                                      className="w-full text-left px-gutter-md py-1.5 font-body text-body-sm text-light-on-surface hover:bg-light-surface-hover"
                                    >
                                      Mark as Completed
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setTaskStatus(task.id, "In Progress")}
                                    className="w-full text-left px-gutter-md py-1.5 font-body text-body-sm text-light-on-surface hover:bg-light-surface-hover"
                                  >
                                    Mark as In Progress
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => postponeTask(task.id)}
                                    className="w-full text-left px-gutter-md py-1.5 font-body text-body-sm text-light-on-surface hover:bg-light-surface-hover"
                                  >
                                    Postpone (+3 Days)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openDrawer(task)}
                                    className="w-full text-left px-gutter-md py-1.5 font-body text-body-sm text-light-on-surface hover:bg-light-surface-hover"
                                  >
                                    Edit Task
                                  </button>
                                  <div className="my-1 border-t border-border-subtle" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteModalTaskId(task.id);
                                      setOpenMenuId(null);
                                    }}
                                    className="w-full text-left px-gutter-md py-1.5 font-body text-body-sm text-error-text hover:bg-error-bg"
                                  >
                                    Delete Task
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </main>
        </div>
      </div>

      {/* Right-Side Task Detail / Edit / Admin Reassignment Drawer */}
      {activeDrawerTask && (
        <div className="fixed inset-0 z-50 flex justify-end bg-light-on-surface/20 backdrop-blur-xs">
          <div className="w-full max-w-md bg-light-surface-card border-l border-border-subtle p-0 flex flex-col shadow-2xl h-screen animate-in slide-in-from-right duration-200">
            <header className="flex items-center justify-between px-gutter-xl py-gutter-lg border-b border-border-subtle">
              <div className="flex items-center gap-gutter-sm">
                {!isAdminUser && activeDrawerTask.isAdmin && (
                  <span className="material-symbols-outlined text-[18px] text-admin-indigo" aria-hidden="true">
                    lock
                  </span>
                )}
                {isAdminUser && (
                  <span className="material-symbols-outlined text-[18px] text-admin-indigo" aria-hidden="true">
                    assignment_ind
                  </span>
                )}
                <h2 className="font-title text-title-md text-light-on-surface">
                  {isAdminUser
                    ? "Task Assignment Details"
                    : activeDrawerTask.isAdmin
                    ? "Admin-Assigned Task"
                    : "Edit Task"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close drawer"
                onClick={closeDrawer}
                className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-subtle hover:text-light-on-surface hover:bg-light-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <form onSubmit={saveDrawerChanges} className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-gutter-xl flex flex-col gap-gutter-lg">
                {/* Admin Read-only Notice for regular employees */}
                {!isAdminUser && activeDrawerTask.isAdmin && (
                  <div className="p-gutter-md rounded bg-admin-tint border border-border-subtle flex items-start gap-gutter-sm">
                    <span className="material-symbols-outlined text-[18px] text-admin-indigo mt-0.5" aria-hidden="true">
                      admin_panel_settings
                    </span>
                    <div>
                      <p className="font-label text-label-md text-admin-text">
                        Assigned by <span>{activeDrawerTask.assignedBy || "Administrator"}</span>
                      </p>
                      <p className="font-body text-body-sm text-light-on-surface-subtle">
                        Task core details are locked by the administrator. You can update your progress status and notes below.
                      </p>
                    </div>
                  </div>
                )}

                {/* Assignee Selector for Admin */}
                {isAdminUser && (
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="edit-assignee" className="font-label text-label-md text-light-on-surface">
                      Assigned To <span className="text-error-text">*</span>
                    </label>
                    <select
                      id="edit-assignee"
                      value={drawerForm.assigneeId || ""}
                      onChange={(e) => setDrawerForm({ ...drawerForm, assigneeId: e.target.value })}
                      className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                    >
                      <option value={user?.id}>Assign to Myself Only ({user?.name || "Marcus"})</option>
                      {userList
                        .filter((u) => u.id !== user?.id)
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.email})
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="edit-title" className="font-label text-label-md text-light-on-surface">
                    Task Title
                  </label>
                  <input
                    id="edit-title"
                    type="text"
                    required
                    disabled={!isAdminUser && activeDrawerTask.isAdmin}
                    value={drawerForm.title}
                    onChange={(e) => setDrawerForm({ ...drawerForm, title: e.target.value })}
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-md text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="edit-desc" className="font-label text-label-md text-light-on-surface">
                    Description
                  </label>
                  <textarea
                    id="edit-desc"
                    rows={3}
                    disabled={!isAdminUser && activeDrawerTask.isAdmin}
                    value={drawerForm.description}
                    onChange={(e) => setDrawerForm({ ...drawerForm, description: e.target.value })}
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue disabled:opacity-60 disabled:cursor-not-allowed"
                  />
                </div>

                <div className="grid grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="edit-status" className="font-label text-label-md text-light-on-surface">
                      Status
                    </label>
                    <select
                      id="edit-status"
                      value={drawerForm.status}
                      onChange={(e) => setDrawerForm({ ...drawerForm, status: e.target.value })}
                      className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                    >
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                      <option value="Postponed">Postponed</option>
                    </select>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="edit-priority" className="font-label text-label-md text-light-on-surface">
                      Priority
                    </label>
                    <select
                      id="edit-priority"
                      disabled={!isAdminUser && activeDrawerTask.isAdmin}
                      value={drawerForm.priority}
                      onChange={(e) => setDrawerForm({ ...drawerForm, priority: e.target.value })}
                      className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Urgent">Urgent</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="edit-category" className="font-label text-label-md text-light-on-surface">
                      Category
                    </label>
                    <input
                      id="edit-category"
                      type="text"
                      disabled={!isAdminUser && activeDrawerTask.isAdmin}
                      value={drawerForm.category}
                      onChange={(e) => setDrawerForm({ ...drawerForm, category: e.target.value })}
                      className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <label htmlFor="edit-due" className="font-label text-label-md text-light-on-surface">
                      Due Date
                    </label>
                    <input
                      id="edit-due"
                      type="date"
                      disabled={!isAdminUser && activeDrawerTask.isAdmin}
                      value={drawerForm.dueDate}
                      onChange={(e) => setDrawerForm({ ...drawerForm, dueDate: e.target.value })}
                      className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="edit-notes" className="font-label text-label-md text-light-on-surface">
                    Notes &amp; Progress Remarks
                  </label>
                  <textarea
                    id="edit-notes"
                    rows={2}
                    placeholder="Add progress notes..."
                    value={drawerForm.notes}
                    onChange={(e) => setDrawerForm({ ...drawerForm, notes: e.target.value })}
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                  />
                </div>

                <div className="pt-gutter-md border-t border-border-subtle flex items-center justify-between text-light-on-surface-subtle font-body text-body-sm tabular-nums">
                  <span>Created: {activeDrawerTask.createdAt}</span>
                  <span>Modified: {activeDrawerTask.modifiedAt}</span>
                </div>
              </div>

              <footer className="px-gutter-xl py-gutter-lg border-t border-border-subtle flex items-center justify-end gap-gutter-sm bg-light-surface-card">
                <button
                  type="button"
                  onClick={closeDrawer}
                  className="px-gutter-lg py-gutter-sm rounded bg-light-surface-card text-light-on-surface border border-border-subtle hover:bg-light-surface-hover font-label text-label-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-text font-label text-label-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Save Changes
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {/* Create Task Modal / Assignment Drawer */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/30 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="rounded-md border border-border-subtle bg-light-surface-card p-0 w-full max-w-lg shadow-2xl animate-in zoom-in-95 duration-150 my-8">
            <header className="flex items-center justify-between px-gutter-xl py-gutter-lg border-b border-border-subtle">
              <div className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-[18px] text-admin-indigo" aria-hidden="true">
                  {isAdminUser ? "assignment_add" : "add_task"}
                </span>
                <h2 className="font-title text-title-md text-light-on-surface">
                  {isAdminUser ? "Create Task Assignment" : "Create New Task"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setCreateModalOpen(false)}
                className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-subtle hover:text-light-on-surface hover:bg-light-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>
            <form onSubmit={handleCreateSubmit} className="p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="new-title" className="font-label text-label-md text-light-on-surface">
                  Task Title <span className="text-error-text">*</span>
                </label>
                <input
                  id="new-title"
                  type="text"
                  required
                  placeholder="e.g., Review Q4 design system tokens"
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-md text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                />
              </div>
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="new-desc" className="font-label text-label-md text-light-on-surface">
                  Description
                </label>
                <textarea
                  id="new-desc"
                  rows={2}
                  placeholder="Optional context or deliverables..."
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                />
              </div>
              <div className="grid grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="new-category" className="font-label text-label-md text-light-on-surface">
                    Category
                  </label>
                  <input
                    id="new-category"
                    type="text"
                    value={createForm.category}
                    onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                    placeholder="Or type custom category"
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="new-priority" className="font-label text-label-md text-light-on-surface">
                    Priority
                  </label>
                  <select
                    id="new-priority"
                    value={createForm.priority}
                    onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                  >
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="new-due" className="font-label text-label-md text-light-on-surface">
                    Due Date
                  </label>
                  <input
                    id="new-due"
                    type="date"
                    value={createForm.dueDate}
                    onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })}
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="new-status" className="font-label text-label-md text-light-on-surface">
                    Initial Status
                  </label>
                  <select
                    id="new-status"
                    value={createForm.status}
                    onChange={(e) => setCreateForm({ ...createForm, status: e.target.value })}
                    className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface border border-border-subtle font-body text-body-sm text-light-on-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus:border-apple-blue"
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                  </select>
                </div>
              </div>

              {/* Employee Selector for Admin (Single or Multiple) */}
              {isAdminUser && (
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-md text-light-on-surface">
                      Assign To <span className="text-error-text">*</span>
                    </span>
                    <span className="font-body text-body-xs text-light-on-surface-subtle">
                      Select one or multiple employees
                    </span>
                  </div>

                  {/* Quick Select Helpers */}
                  <div className="flex items-center gap-3 py-1">
                    <button
                      type="button"
                      onClick={() => setSelectedAssigneeIds(userList.map((u) => u.id))}
                      className="font-label text-label-sm text-primary hover:underline"
                    >
                      Select All
                    </button>
                    <span className="text-border-strong">•</span>
                    <button
                      type="button"
                      onClick={() => setSelectedAssigneeIds([])}
                      className="font-label text-label-sm text-light-on-surface-subtle hover:underline"
                    >
                      Clear Selection
                    </button>
                    <span className="text-border-strong">•</span>
                    <button
                      type="button"
                      onClick={() => setSelectedAssigneeIds([user?.id])}
                      className="font-label text-label-sm text-admin-text hover:underline"
                    >
                      Assign to Myself Only
                    </button>
                  </div>

                  <div className="border border-border-subtle rounded bg-light-surface divide-y divide-border-subtle max-h-48 overflow-y-auto">
                    {userList.length === 0 ? (
                      <div className="p-gutter-md text-center font-body text-body-sm text-light-on-surface-subtle">
                        Loading employees...
                      </div>
                    ) : (
                      userList.map((emp) => {
                        const isChecked = selectedAssigneeIds.includes(emp.id);
                        const isSelf = emp.id === user?.id;
                        return (
                          <label
                            key={emp.id}
                            className={`flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm hover:bg-light-surface-hover cursor-pointer transition-colors ${
                              isChecked ? "bg-primary-tint/40" : ""
                            }`}
                          >
                            <span className="flex items-center gap-gutter-sm min-w-0">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  setSelectedAssigneeIds((prev) =>
                                    prev.includes(emp.id)
                                      ? prev.filter((id) => id !== emp.id)
                                      : [...prev, emp.id]
                                  );
                                }}
                                className="rounded border-border-strong text-primary focus:ring-primary w-4 h-4 flex-shrink-0"
                              />
                              <div className="w-7 h-7 rounded-full bg-admin-indigo text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
                                {getInitials(emp.name)}
                              </div>
                              <span className="flex flex-col min-w-0">
                                <span className="font-body text-body-sm text-light-on-surface font-medium truncate">
                                  {emp.name} {isSelf && <span className="text-apple-blue font-semibold text-xs ml-1">(You)</span>}
                                </span>
                                <span className="font-body text-body-xs text-light-on-surface-subtle truncate text-xs">
                                  {emp.email}
                                </span>
                              </span>
                            </span>
                            <span className="px-2 py-0.5 rounded text-[11px] font-label uppercase tracking-wider bg-light-surface-card border border-border-subtle text-light-on-surface-subtle flex-shrink-0">
                              {emp.role}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                  <p className="font-body text-body-sm text-admin-text bg-admin-tint px-gutter-md py-gutter-xs rounded-sm">
                    When multiple employees are selected, each receives an individual task assignment.
                  </p>
                </div>
              )}

              <footer className="pt-gutter-md border-t border-border-subtle flex items-center justify-end gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-gutter-lg py-gutter-sm rounded bg-light-surface-card text-light-on-surface border border-border-subtle hover:bg-light-surface-hover font-label text-label-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-text font-label text-label-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {isAdminUser ? "Assign Task" : "Create Task"}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModalTaskId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/30 backdrop-blur-xs p-4">
          <div className="rounded-md border border-border-subtle bg-light-surface-card p-gutter-xl w-full max-w-sm shadow-2xl animate-in zoom-in-95 duration-150">
            <h2 className="font-title text-title-md text-light-on-surface mb-gutter-xs">Delete Task?</h2>
            <p className="font-body text-body-sm text-light-on-surface-subtle mb-gutter-lg">
              This action cannot be undone. The task will be permanently removed from your list.
            </p>
            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setDeleteModalTaskId(null)}
                className="px-gutter-lg py-gutter-sm rounded bg-light-surface-card text-light-on-surface border border-border-subtle hover:bg-light-surface-hover font-label text-label-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteTask}
                className="px-gutter-lg py-gutter-sm rounded bg-error-bg text-error-text hover:bg-border-subtle font-label text-label-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Delete Task
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      <div
        id="toast"
        role="status"
        aria-live="polite"
        className={`fixed bottom-6 right-6 z-50 ${
          toastVisible ? "flex" : "hidden"
        } items-center gap-gutter-sm px-gutter-lg py-gutter-md rounded-md bg-light-on-surface text-on-primary shadow-lg font-label text-label-md transition-all duration-200`}
      >
        <span className="material-symbols-outlined text-[18px] text-success-dot" aria-hidden="true">
          check_circle
        </span>
        <span id="toast-msg">{toastMessage}</span>
      </div>
    </div>
  );
}
