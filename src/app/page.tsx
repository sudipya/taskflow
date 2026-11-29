
"use client";

import { useEffect, useState } from "react";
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

const colors = ["#a78bfa", "#38bdf8", "#34d399", "#fbbf24", "#f472b6"];

export default function Home() {
  const [boards, setBoards] = useState<Board[]>([]);
  const [activeBoardId, setActiveBoardId] = useState("");
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"High" | "Medium" | "Low">("Medium");
  const [status, setStatus] = useState("");

  const activeBoard = boards.find((b) => b.id === activeBoardId);
  const tasks = activeBoard?.tasks ?? [];
  const columns = activeBoard?.columns ?? [];

  async function loadBoards() {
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

  useEffect(() => {
    loadBoards();
  }, []);

  async function createBoard() {
    const name = prompt("Enter your new board name:");
    if (!name?.trim()) return;

    const { data, error } = await supabase
      .from("boards")
      .insert({ title: name.trim() })
      .select()
      .single();

    if (error) {
      alert(error.message);
      return;
    }

    const defaultLists = ["To Do", "In Progress", "Completed"];

    const { error: listError } = await supabase.from("lists").insert(
      defaultLists.map((list, index) => ({
        board_id: data.id,
        title: list,
        position: index,
      }))
    );

    if (listError) {
      alert(listError.message);
      return;
    }

    await loadBoards();
    setActiveBoardId(data.id);
  }

  async function renameBoard() {
    const name = prompt("Enter a new board name:", activeBoard?.name);
    if (!name?.trim() || !activeBoard) return;

    const { error } = await supabase
      .from("boards")
      .update({ title: name.trim() })
      .eq("id", activeBoard.id);

    if (error) {
      alert(error.message);
      return;
    }

    await loadBoards();
  }

  async function deleteBoard() {
    if (!activeBoard) return;

    if (boards.length <= 1) {
      alert("You must keep at least one board.");
      return;
    }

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
    await loadBoards();
  }

  async function addColumn() {
    if (!activeBoard) return;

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

    await loadBoards();
  }

  async function renameColumn(columnId: string) {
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

    await loadBoards();
  }

  async function deleteColumn(columnId: string) {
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

    await loadBoards();
  }

  function openNewTask(columnStatus = columns[0]?.id ?? "") {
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

  function openEditTask(task: Task) {
    setEditingId(task.id);
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority);
    setStatus(task.status);
    setModalOpen(true);
  }

  async function saveTask() {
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
    await loadBoards();
  }

  async function moveTask(taskId: string, newStatus: string) {
    const { error } = await supabase
      .from("cards")
      .update({ list_id: newStatus })
      .eq("id", taskId);

    if (error) {
      alert(error.message);
      return;
    }

    await loadBoards();
  }

  async function deleteTask(taskId: string) {
    const { error } = await supabase
      .from("cards")
      .delete()
      .eq("id", taskId);

    if (error) {
      alert(error.message);
      return;
    }

    await loadBoards();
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
          <div className="avatar">S</div>
          <div>
            <strong>My Workspace</strong>
            <small>Free plan</small>
          </div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <span>/</span> <strong>{activeBoard?.name ?? "Boards"}</strong>
          </div>
          <div className="profile">S</div>
        </header>

        <div className="content">
          {!activeBoard ? (
            <div>
              <h1>Welcome to TaskFlow</h1>
              <p className="subtitle">Create a board to get started.</p>
              <button className="add-button" onClick={createBoard}>
                + Create board
              </button>
            </div>
          ) : (
            <>
              <div className="welcome-row">
                <div>
                  <p className="eyebrow">YOUR WORKSPACE</p>
                  <h1>{activeBoard.name} <span>✦</span></h1>
                  <p className="subtitle">Organize your work. Get things done.</p>
                  <div className="board-management">
                    <button onClick={renameBoard}>✎ Rename board</button>
                    <button onClick={deleteBoard}>× Delete board</button>
                  </div>
                </div>

                <button
                  className="ai-button"
                  onClick={() => {
                    const remaining = tasks.filter((t) => t.status !== columns.find((c) => c.title.toLowerCase().includes("completed"))?.id);
                    alert(
                      `Board summary\n\nTotal tasks: ${tasks.length}\nRemaining tasks: ${remaining.length}\nCompleted tasks: ${tasks.length - remaining.length}`
                    );
                  }}
                >
                  ✧ AI Summary
                </button>
              </div>

              <div className="stats">
                <div className="stat-card">
                  <span>Total tasks</span>
                  <strong>{tasks.length}</strong>
                </div>
                <div className="stat-card">
                  <span>In progress</span>
                  <strong>
                    {tasks.filter((t) =>
                      columns.find((c) => c.id === t.status)?.title.toLowerCase().includes("progress")
                    ).length}
                  </strong>
                </div>
                <div className="stat-card">
                  <span>Completed</span>
                  <strong>
                    {tasks.filter((t) =>
                      columns.find((c) => c.id === t.status)?.title.toLowerCase().includes("completed")
                    ).length}
                  </strong>
                </div>
              </div>

              <div className="board-heading">
                <h2>Project board</h2>
                <div className="board-actions">
                  <button className="list-add-button" onClick={addColumn}>+ Add list</button>
                  <button className="add-button" onClick={() => openNewTask()}>
                    + Add task
                  </button>
                </div>
              </div>

              <div className="board">
                {columns.map((column) => (
                  <div
                    className="column"
                    key={column.id}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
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

                      <div className="list-actions">
                        <button onClick={() => openNewTask(column.id)} title="Add task">+</button>
                        <button onClick={() => renameColumn(column.id)} title="Rename list">✎</button>
                        <button onClick={() => deleteColumn(column.id)} title="Delete list">×</button>
                      </div>
                    </div>

                    <div className="task-list">
                      {tasks
                        .filter((task) => task.status === column.id)
                        .map((task) => (
                          <article
                            className="task-card"
                            key={task.id}
                            draggable
                            onDragStart={(e) =>
                              e.dataTransfer.setData("taskId", task.id)
                            }
                          >
                            <div className="task-top">
                              <span className={`priority ${task.priority.toLowerCase()}`}>
                                {task.priority}
                              </span>
                              <div className="task-actions">
                                <button className="edit-button" onClick={() => openEditTask(task)}>✎</button>
                                <button className="delete-button" onClick={() => deleteTask(task.id)}>×</button>
                              </div>
                            </div>

                            <h3>{task.title}</h3>
                            <p>{task.description || "No description"}</p>

                            <div className="task-footer">
                              <div className="mini-avatar">S</div>
                              <span>My Workspace</span>
                            </div>
                          </article>
                        ))}
                    </div>

                    <button className="column-add" onClick={() => openNewTask(column.id)}>
                      + Add a task
                    </button>
                  </div>
                ))}

                <button className="add-column-card" onClick={addColumn}>
                  + Add another list
                </button>
              </div>

              <p className="footer-note">
                Made for better teamwork. <span>✦</span> TaskFlow
              </p>
            </>
          )}
        </div>
      </section>

      {modalOpen && (
        <div className="modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="task-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingId ? "Edit task" : "Create a task"}</h2>
              <button className="modal-close" onClick={() => setModalOpen(false)}>×</button>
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
              onChange={(e) => setPriority(e.target.value as Task["priority"])}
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
              <button className="cancel-button" onClick={() => setModalOpen(false)}>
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
