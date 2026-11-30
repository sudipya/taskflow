
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Task = {
  id: string;
  title: string;
  description: string;
  priority: "High" | "Medium" | "Low";
  status: string;
};

type Column = {
  id: string;
  title: string;
  color: string;
};

type Board = {
  id: string;
  name: string;
  tasks: Task[];
  columns: Column[];
};

type BoardMember = {
  user_id: string;
  email: string;
  role: string;
};

const colors = ["#a78bfa", "#38bdf8", "#34d399", "#fbbf24", "#f472b6"];

export default function Home() {
  const router = useRouter();

  const [boards, setBoards] = useState<Board[]>([]);
  const [activeBoardId, setActiveBoardId] = useState("");
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [boardRoles, setBoardRoles] = useState<Record<string, string>>({});
  const [members, setMembers] = useState<BoardMember[]>([]);
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<"member" | "viewer">("member");
  const [membersLoading, setMembersLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"High" | "Medium" | "Low">("Medium");
  const [status, setStatus] = useState("");

  const activeBoard = boards.find((b) => b.id === activeBoardId);
  const tasks = activeBoard?.tasks ?? [];
  const columns = activeBoard?.columns ?? [];

  const activeRole = boardRoles[activeBoardId] ?? "";
  const isOwner = activeRole === "owner";
  const canManageTasks = isOwner || activeRole === "member";

  // LOAD BOARDS AND USER PERMISSIONS
  async function loadBoards(currentUserId: string) {
    setLoading(true);

    const { data: memberships, error: membershipError } = await supabase
      .from("board_members")
      .select("board_id, role")
      .eq("user_id", currentUserId);

    if (membershipError) {
      console.error(membershipError);
      alert("Could not load permissions: " + membershipError.message);
      setLoading(false);
      return;
    }

    const roles: Record<string, string> = {};

    (memberships ?? []).forEach((membership) => {
      roles[membership.board_id] = membership.role;
    });

    setBoardRoles(roles);

    const { data: boardData, error: boardError } = await supabase
      .from("boards")
      .select("*")
      .order("created_at");

    if (boardError) {
      console.error(boardError);
      alert("Could not load boards: " + boardError.message);
      setLoading(false);
      return;
    }

    const { data: listData, error: listError } = await supabase
      .from("lists")
      .select("*")
      .order("position");

    if (listError) {
      console.error(listError);
      alert("Could not load lists: " + listError.message);
      setLoading(false);
      return;
    }

    const { data: cardData, error: cardError } = await supabase
      .from("cards")
      .select("*")
      .order("position");

    if (cardError) {
      console.error(cardError);
      alert("Could not load tasks: " + cardError.message);
      setLoading(false);
      return;
    }

    const formattedBoards: Board[] = (boardData ?? []).map((board) => {
      const boardLists = (listData ?? []).filter(
        (list) => list.board_id === board.id
      );

      const formattedColumns: Column[] = boardLists.map((list, index) => ({
        id: list.id,
        title: list.title,
        color: colors[index % colors.length],
      }));

      const formattedTasks: Task[] = (cardData ?? [])
        .filter((card) =>
          boardLists.some((list) => list.id === card.list_id)
        )
        .map((card) => ({
          id: card.id,
          title: card.title,
          description: card.description ?? "",
          priority:
            card.priority?.toLowerCase() === "high"
              ? "High"
              : card.priority?.toLowerCase() === "low"
                ? "Low"
                : "Medium",
          status: card.list_id,
        }));

      return {
        id: board.id,
        name: board.title,
        tasks: formattedTasks,
        columns: formattedColumns,
      };
    });

    setBoards(formattedBoards);

    setActiveBoardId((current) => {
      if (formattedBoards.some((b) => b.id === current)) return current;
      return formattedBoards[0]?.id ?? "";
    });

    setLoading(false);
  }

  // CHECK LOGIN
  useEffect(() => {
    let cancelled = false;

    async function checkLogin() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (cancelled) return;

      if (!session) {
        router.replace("/login");
        return;
      }

      setUserId(session.user.id);
      setUserEmail(session.user.email ?? "");

      await loadBoards(session.user.id);
    }

    checkLogin();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        router.replace("/login");
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [router]);

  // LOAD TEAM MEMBERS (OWNER ONLY)
  async function loadMembers(boardId: string) {
    setMembersLoading(true);
    const { data, error } = await supabase.rpc("get_board_members", {
      p_board_id: boardId,
    });

    if (error) {
      console.error(error);
      alert("Could not load team members: " + error.message);
      setMembers([]);
    } else {
      setMembers((data ?? []) as BoardMember[]);
    }
    setMembersLoading(false);
  }

  useEffect(() => {
    if (activeBoardId && isOwner) {
      loadMembers(activeBoardId);
    } else {
      setMembers([]);
    }
  }, [activeBoardId, isOwner]);

  // ADD A TEAM MEMBER
  async function addMember() {
    if (!isOwner || !activeBoardId) return;
    if (!memberEmail.trim()) {
      alert("Enter the email address of an existing TaskFlow user.");
      return;
    }

    const { error } = await supabase.rpc("add_board_member_by_email", {
      p_board_id: activeBoardId,
      p_email: memberEmail.trim(),
      p_role: memberRole,
    });

    if (error) {
      alert(error.message);
      return;
    }

    alert("Team member added successfully.");
    setMemberEmail("");
    await loadMembers(activeBoardId);
    await loadBoards(userId);
  }

  // REMOVE A TEAM MEMBER
  async function removeMember(memberId: string) {
    if (!isOwner || !activeBoardId) return;
    if (memberId === userId) {
      alert("You cannot remove yourself as the board owner.");
      return;
    }
    if (!confirm("Remove this person from the board?")) return;

    const { error } = await supabase
      .from("board_members")
      .delete()
      .eq("board_id", activeBoardId)
      .eq("user_id", memberId);

    if (error) {
      alert(error.message);
      return;
    }

    await loadMembers(activeBoardId);
  }

  // LOGOUT
  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    router.replace("/login");
  }

  // CREATE BOARD (secure database function)
  async function createBoard() {
    if (!userId) return;

    const name = prompt("Enter your new board name:");
    if (!name?.trim()) return;

    const { data: newBoardId, error } = await supabase.rpc(
      "create_board_with_defaults",
      { p_title: name.trim() }
    );

    if (error) {
      alert("Could not create board: " + error.message);
      return;
    }

    await loadBoards(userId);
    setActiveBoardId(newBoardId);
  }

  // RENAME BOARD
  async function renameBoard() {
    if (!isOwner || !activeBoard) return;

    const name = prompt("Enter a new board name:", activeBoard.name);
    if (!name?.trim()) return;

    const { error } = await supabase
      .from("boards")
      .update({ title: name.trim() })
      .eq("id", activeBoard.id);

    if (error) {
      alert(error.message);
      return;
    }

    await loadBoards(userId);
  }

  // DELETE BOARD
  async function deleteBoard() {
    if (!isOwner || !activeBoard) return;

    if (!confirm(`Delete "${activeBoard.name}" and all its tasks?`)) return;

    const { error } = await supabase
      .from("boards")
      .delete()
      .eq("id", activeBoard.id);

    if (error) {
      alert(error.message);
      return;
    }

    setActiveBoardId("");
    await loadBoards(userId);
  }

  // ADD LIST
  async function addColumn() {
    if (!isOwner || !activeBoard) return;

    const name = prompt("Enter your new list name:");
    if (!name?.trim()) return;

    const { error } = await supabase.from("lists").insert({
      board_id: activeBoard.id,
      title: name.trim(),
      position: columns.length,
    });

    if (error) {
      alert(error.message);
      return;
    }

    await loadBoards(userId);
  }

  // RENAME LIST
  async function renameColumn(columnId: string) {
    if (!isOwner) return;

    const column = columns.find((c) => c.id === columnId);
    if (!column) return;

    const name = prompt("Enter the new list name:", column.title);
    if (!name?.trim()) return;

    const { error } = await supabase
      .from("lists")
      .update({ title: name.trim() })
      .eq("id", columnId);

    if (error) {
      alert(error.message);
      return;
    }

    await loadBoards(userId);
  }

  // DELETE LIST
  async function deleteColumn(columnId: string) {
    if (!isOwner) return;

    const column = columns.find((c) => c.id === columnId);
    if (!column) return;

    if (!confirm(`Delete "${column.title}" and its tasks?`)) return;

    const { error } = await supabase
      .from("lists")
      .delete()
      .eq("id", columnId);

    if (error) {
      alert(error.message);
      return;
    }

    await loadBoards(userId);
  }

  // OPEN NEW TASK
  function openNewTask(columnStatus = columns[0]?.id ?? "") {
    if (!canManageTasks) return;

    if (!columnStatus) {
      alert("Create a list first.");
      return;
    }

    setEditingId(null);
    setTitle("");
    setDescription("");
    setPriority("Medium");
    setStatus(columnStatus);
    setModalOpen(true);
  }

  // OPEN EDIT TASK
  function openEditTask(task: Task) {
    if (!canManageTasks) return;

    setEditingId(task.id);
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority);
    setStatus(task.status);
    setModalOpen(true);
  }

  // SAVE TASK
  async function saveTask() {
    if (!canManageTasks) return;

    if (!title.trim()) {
      alert("Please enter a task title.");
      return;
    }

    if (!status) {
      alert("Please select a list.");
      return;
    }

    const taskData = {
      title: title.trim(),
      description: description.trim(),
      priority: priority.toLowerCase(),
      list_id: status,
    };

    if (editingId) {
      const { error } = await supabase
        .from("cards")
        .update(taskData)
        .eq("id", editingId);

      if (error) {
        alert(error.message);
        return;
      }
    } else {
      const { error } = await supabase.from("cards").insert({
        ...taskData,
        position: tasks.length,
      });

      if (error) {
        alert(error.message);
        return;
      }
    }

    setModalOpen(false);
    await loadBoards(userId);
  }

  // MOVE TASK
  async function moveTask(taskId: string, newStatus: string) {
    if (!canManageTasks) return;

    const { error } = await supabase
      .from("cards")
      .update({ list_id: newStatus })
      .eq("id", taskId);

    if (error) {
      alert(error.message);
      return;
    }

    await loadBoards(userId);
  }

  // DELETE TASK
  async function deleteTask(taskId: string) {
    if (!canManageTasks) return;

    const { error } = await supabase
      .from("cards")
      .delete()
      .eq("id", taskId);

    if (error) {
      alert(error.message);
      return;
    }

    await loadBoards(userId);
  }

  if (loading) {
    return (
      <main className="app-shell" style={{ padding: 40 }}>
        Loading TaskFlow...
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">T</div>
          <span>taskflow</span>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <nav className="navigation">
          <a className="nav-item active" href="#">▦ &nbsp; Boards</a>
          <a className="nav-item" href="#">◷ &nbsp; Activity</a>
          <a className="nav-item" href="#">⚙ &nbsp; Settings</a>
        </nav>

        <div className="boards-section">
          <div className="boards-label">YOUR BOARDS</div>

          {boards.map((board) => (
            <button
              key={board.id}
              className={`board-nav-item ${
                activeBoardId === board.id ? "selected" : ""
              }`}
              onClick={() => setActiveBoardId(board.id)}
            >
              <span>▦</span>
              <span className="board-nav-name">{board.name}</span>
            </button>
          ))}

          <button className="new-board-button" onClick={createBoard}>
            + Create board
          </button>
        </div>

        <div className="sidebar-bottom">
          <div className="avatar">
            {(userEmail[0] ?? "S").toUpperCase()}
          </div>
          <div>
            <strong>{userEmail || "My Workspace"}</strong>
            <small>TaskFlow account</small>
          </div>
          <button onClick={logout}>Log out</button>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span>{" "}
            <strong>{activeBoard?.name ?? "Boards"}</strong>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {activeRole && (
              <span
                style={{
                  padding: "7px 12px",
                  borderRadius: 20,
                  background: "#eee7ff",
                  color: "#7041c5",
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {activeRole.toUpperCase()}
              </span>
            )}
            <div className="profile">
              {(userEmail[0] ?? "S").toUpperCase()}
            </div>
          </div>
        </header>

        <div className="content">
          {!activeBoard ? (
            <div>
              <h1>Welcome to TaskFlow</h1>
              <p className="subtitle">
                Create a board to get started.
              </p>
              <button className="add-button" onClick={createBoard}>
                + Create board
              </button>
            </div>
          ) : (
            <>
              <div className="welcome-row">
                <div>
                  <p className="eyebrow">YOUR WORKSPACE</p>
                  <h1>
                    {activeBoard.name} <span>✦</span>
                  </h1>
                  <p className="subtitle">
                    Organize your work. Get things done.
                  </p>

                  <p style={{ fontSize: 13, color: "#777", marginTop: 8 }}>
                    Your role: <strong>{activeRole.toUpperCase()}</strong>
                  </p>

                  {isOwner && (
                    <div className="board-management">
                      <button onClick={renameBoard}>✎ Rename board</button>
                      <button onClick={deleteBoard}>× Delete board</button>
                    </div>
                  )}
                </div>

                <button
                  className="ai-button"
                  onClick={() => {
                    const completedColumn = columns.find((c) =>
                      c.title.toLowerCase().includes("completed")
                    );

                    const completed = tasks.filter(
                      (t) => t.status === completedColumn?.id
                    ).length;

                    alert(
                      `Board summary\n\nTotal tasks: ${tasks.length}\nRemaining tasks: ${tasks.length - completed}\nCompleted tasks: ${completed}`
                    );
                  }}
                >
                  ✧ AI Summary
                </button>
              </div>

              {isOwner && (
                <section
                  style={{
                    background: "#ffffff",
                    border: "1px solid #eeeaf5",
                    borderRadius: 16,
                    padding: 20,
                    marginBottom: 24,
                    boxShadow: "0 4px 18px rgba(40, 25, 70, 0.04)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: 18 }}>Team members</h2>
                      <p style={{ margin: "5px 0 0", color: "#777", fontSize: 13 }}>
                        Add existing TaskFlow users and manage board access.
                      </p>
                    </div>
                    <span style={{ fontSize: 12, color: "#7041c5", fontWeight: 700 }}>
                      {members.length} {members.length === 1 ? "member" : "members"}
                    </span>
                  </div>

                  <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
                    <input
                      className="form-input"
                      style={{ flex: "1 1 220px", minWidth: 180 }}
                      type="email"
                      placeholder="Enter registered user's email"
                      value={memberEmail}
                      onChange={(e) => setMemberEmail(e.target.value)}
                    />
                    <select
                      className="form-input"
                      style={{ width: 130 }}
                      value={memberRole}
                      onChange={(e) => setMemberRole(e.target.value as "member" | "viewer")}
                    >
                      <option value="member">Member</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    <button className="add-button" onClick={addMember}>
                      + Add member
                    </button>
                  </div>

                  <div style={{ marginTop: 16 }}>
                    {membersLoading ? (
                      <p style={{ color: "#777", fontSize: 13 }}>Loading team...</p>
                    ) : members.length === 0 ? (
                      <p style={{ color: "#777", fontSize: 13 }}>No team members found.</p>
                    ) : (
                      members.map((member) => (
                        <div
                          key={member.user_id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 12,
                            padding: "11px 0",
                            borderTop: "1px solid #f0edf5",
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>
                              {member.email || member.user_id}
                              {member.user_id === userId ? " (You)" : ""}
                            </div>
                            <div style={{ color: "#888", fontSize: 12, marginTop: 3 }}>
                              {member.role.toUpperCase()}
                            </div>
                          </div>
                          {member.role !== "owner" && (
                            <button
                              onClick={() => removeMember(member.user_id)}
                              style={{
                                border: "1px solid #f1d8dc",
                                background: "#fff7f8",
                                color: "#bd4658",
                                borderRadius: 8,
                                padding: "7px 10px",
                                cursor: "pointer",
                                fontSize: 12,
                                flexShrink: 0,
                              }}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </section>
              )}

              <div className="stats">
                <div className="stat-card">
                  <span>Total tasks</span>
                  <strong>{tasks.length}</strong>
                </div>

                <div className="stat-card">
                  <span>In progress</span>
                  <strong>
                    {tasks.filter((t) =>
                      columns
                        .find((c) => c.id === t.status)
                        ?.title.toLowerCase()
                        .includes("progress")
                    ).length}
                  </strong>
                </div>

                <div className="stat-card">
                  <span>Completed</span>
                  <strong>
                    {tasks.filter((t) =>
                      columns
                        .find((c) => c.id === t.status)
                        ?.title.toLowerCase()
                        .includes("completed")
                    ).length}
                  </strong>
                </div>
              </div>

              <div className="board-heading">
                <h2>Project board</h2>

                <div className="board-actions">
                  {isOwner && (
                    <button
                      className="list-add-button"
                      onClick={addColumn}
                    >
                      + Add list
                    </button>
                  )}

                  {canManageTasks && (
                    <button
                      className="add-button"
                      onClick={() => openNewTask()}
                    >
                      + Add task
                    </button>
                  )}
                </div>
              </div>

              <div className="board">
                {columns.map((column) => (
                  <div
                    className="column"
                    key={column.id}
                    onDragOver={(e) => {
                      if (canManageTasks) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      if (!canManageTasks) return;

                      const id = e.dataTransfer.getData("taskId");
                      if (id) moveTask(id, column.id);
                    }}
                  >
                    <div className="column-heading">
                      <div className="column-title">
                        <span
                          className="status-dot"
                          style={{ background: column.color }}
                        />
                        {column.title}
                        <span className="task-count">
                          {tasks.filter((t) => t.status === column.id).length}
                        </span>
                      </div>

                      {isOwner && (
                        <div className="list-actions">
                          <button
                            onClick={() => openNewTask(column.id)}
                            title="Add task"
                          >
                            +
                          </button>
                          <button
                            onClick={() => renameColumn(column.id)}
                            title="Rename list"
                          >
                            ✎
                          </button>
                          <button
                            onClick={() => deleteColumn(column.id)}
                            title="Delete list"
                          >
                            ×
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="task-list">
                      {tasks
                        .filter((task) => task.status === column.id)
                        .map((task) => (
                          <article
                            className="task-card"
                            key={task.id}
                            draggable={canManageTasks}
                            onDragStart={(e) => {
                              if (canManageTasks) {
                                e.dataTransfer.setData("taskId", task.id);
                              }
                            }}
                          >
                            <div className="task-top">
                              <span
                                className={`priority ${task.priority.toLowerCase()}`}
                              >
                                {task.priority}
                              </span>

                              {canManageTasks && (
                                <div className="task-actions">
                                  <button
                                    className="edit-button"
                                    onClick={() => openEditTask(task)}
                                  >
                                    ✎
                                  </button>
                                  <button
                                    className="delete-button"
                                    onClick={() => deleteTask(task.id)}
                                  >
                                    ×
                                  </button>
                                </div>
                              )}
                            </div>

                            <h3>{task.title}</h3>
                            <p>{task.description || "No description"}</p>

                            <div className="task-footer">
                              <div className="mini-avatar">
                                {(userEmail[0] ?? "S").toUpperCase()}
                              </div>
                              <span>TaskFlow</span>
                            </div>
                          </article>
                        ))}
                    </div>

                    {canManageTasks && (
                      <button
                        className="column-add"
                        onClick={() => openNewTask(column.id)}
                      >
                        + Add a task
                      </button>
                    )}
                  </div>
                ))}

                {isOwner && (
                  <button className="add-column-card" onClick={addColumn}>
                    + Add another list
                  </button>
                )}
              </div>

              <p className="footer-note">
                Made for better teamwork. <span>✦</span> TaskFlow
              </p>
            </>
          )}
        </div>
      </section>

      {modalOpen && canManageTasks && (
        <div
          className="modal-overlay"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="task-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>{editingId ? "Edit task" : "Create a task"}</h2>
              <button
                className="modal-close"
                onClick={() => setModalOpen(false)}
              >
                ×
              </button>
            </div>

            <label className="form-label">Task title</label>
            <input
              className="form-input"
              placeholder="What needs to be done?"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />

            <label className="form-label">Description</label>
            <textarea
              className="form-input form-textarea"
              placeholder="Describe your task..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <label className="form-label">Priority</label>
            <select
              className="form-input"
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as Task["priority"])
              }
            >
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>

            <label className="form-label">List</label>
            <select
              className="form-input"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {columns.map((column) => (
                <option value={column.id} key={column.id}>
                  {column.title}
                </option>
              ))}
            </select>

            <div className="modal-actions">
              <button
                className="cancel-button"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>

              <button className="save-button" onClick={saveTask}>
                {editingId ? "Save changes" : "Create task"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
