import { useState, useMemo } from "react";
import { Edit2, Trash2, Plus, Calendar, Search, X, Filter, Star, Eye, MessageCircle, Zap, AlertOctagon, DollarSign, Copy, ChevronDown } from "lucide-react";
import { differenceInDays, parseISO, isWithinInterval, format } from "date-fns";
import { Task, KanbanStatus, KANBAN_COLUMNS, RU_MONTHS_SHORT, TaskPriority } from "./calendarTypes";

function formatShortDate(dateStr: string): string {
  const d = parseISO(dateStr);
  return `${d.getDate()} ${RU_MONTHS_SHORT[d.getMonth()]}`;
}
function pluralizeDays(n: number): string {
  if (n === 1) return "1 день";
  if (n >= 2 && n <= 4) return `${n} дня`;
  return `${n} дней`;
}

const TODAY_COL_ID = "today" as const;
const TODAY_COLUMN = { id: TODAY_COL_ID, label: "Сегодня", color: "#F59E0B", bg: "#FEF3C7", lightBg: "#FFFBEB" };
const OVERDUE_COL_ID = "overdue" as const;
const OVERDUE_COLUMN = { id: OVERDUE_COL_ID, label: "Просрочено", color: "#DC2626", bg: "#FEE2E2", lightBg: "#FFF5F5" };
const DELETED_COL_ID = "deleted" as const;
const DELETED_COLUMN = { id: DELETED_COL_ID, label: "Удалённые", color: "#6B7280", bg: "#F3F4F6", lightBg: "#F9FAFB" };
type ColId = KanbanStatus | typeof TODAY_COL_ID | typeof OVERDUE_COL_ID | typeof DELETED_COL_ID;
const BASE_KANBAN_COLUMNS = KANBAN_COLUMNS.filter(c => c.id !== "overdue" && c.id !== "deleted");
const ALL_COLUMNS = [TODAY_COLUMN, ...BASE_KANBAN_COLUMNS, OVERDUE_COLUMN, DELETED_COLUMN] as Array<{ id: ColId; label: string; color: string; bg: string; lightBg: string }>;

// ── Task Detail Popup ─────────────────────────────────────────
function TaskDetailPopup({ task, onClose, onEdit }: { task: Task; onClose: () => void; onEdit: () => void }) {
  const col = KANBAN_COLUMNS.find(c => c.id === task.status);
  const start = parseISO(task.startDate);
  const end = parseISO(task.endDate);
  const duration = differenceInDays(end, start) + 1;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const isOverdue = end < today && task.status !== "done";
  const comments = task.comments ?? (task.description ? [task.description] : []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-4 border-b border-gray-100" style={{ borderLeft: `5px solid ${task.color}` }}>
          <div className="flex-1 min-w-0 pr-3">
            <p className="font-bold text-gray-900 text-base leading-snug">{task.title}</p>
            {task.category && <p className="text-xs text-gray-400 mt-0.5">📁 {task.category}</p>}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button onClick={() => { onEdit(); onClose(); }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-blue-400 text-blue-500 text-xs font-semibold hover:bg-blue-500 hover:text-white transition-all">
              <Edit2 className="w-3 h-3" /> Редактировать
            </button>
            <button onClick={onClose} className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100">✕</button>
          </div>
        </div>

        <div className="px-6 py-4 space-y-3 max-h-[60vh] overflow-y-auto">
          {/* Status + Priority */}
          <div className="flex flex-wrap gap-2">
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold text-white" style={{ backgroundColor: col?.color }}>{col?.label}</span>
            {task.priority === "urgent" && <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-100 text-orange-600 text-xs font-semibold"><Zap className="w-3 h-3" />Срочно</span>}
            {isOverdue && <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 text-red-600 text-xs font-semibold"><AlertOctagon className="w-3 h-3" />Просрочена</span>}
            {task.isCommunication && <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-500 text-xs font-semibold">💬 Коммуникация</span>}
            {task.saleMade && <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-green-100 text-green-600 text-xs font-semibold"><DollarSign className="w-3 h-3" />Продажа</span>}
          </div>

          {/* Dates */}
          <div className={`flex items-center gap-2 text-sm ${isOverdue ? "text-red-400" : "text-gray-500"}`}>
            <Calendar className="w-4 h-4 flex-shrink-0" />
            <span>{format(start, "dd.MM.yyyy")} → {format(end, "dd.MM.yyyy")}</span>
            <span className="text-gray-300">·</span>
            <span>{pluralizeDays(duration)}</span>
          </div>

          {/* Assignees */}
          {(task.assignees ?? []).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {task.assignees!.map(a => (
                <span key={a.id} className="flex items-center gap-1 px-2.5 py-1 rounded-full text-white text-xs font-medium" style={{ backgroundColor: a.color }}>
                  👤 {a.name}
                </span>
              ))}
            </div>
          )}

          {/* Tags */}
          {task.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {task.tags.map(tag => (
                <span key={tag} className="px-2 py-0.5 rounded-lg text-xs font-medium" style={{ backgroundColor: task.color + "18", color: task.color }}>#{tag}</span>
              ))}
            </div>
          )}

          {/* Comments */}
          {comments.length > 0 && (
            <div className="bg-gray-50 rounded-xl p-3 space-y-2">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5" /> Комментарии
              </p>
              {comments.map((c, i) => (
                <p key={i} className="text-sm text-gray-700 leading-relaxed">{c}</p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface KanbanBoardProps {
  tasks: Task[];
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  onUpdateStatus: (taskId: string, status: KanbanStatus) => void;
  onAdd: (status: KanbanStatus) => void;
}

export function KanbanBoard({ tasks, onEdit, onDelete, onUpdateStatus, onAdd }: KanbanBoardProps) {
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<ColId | null>(null);
  const [search, setSearch] = useState("");
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [hiddenCols, setHiddenCols] = useState<Set<ColId>>(new Set());
  const [commFilter, setCommFilter] = useState<"all"|"hide"|"only">("all");
  const [detailTask, setDetailTask] = useState<Task | null>(null);

  const today = useMemo(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }, []);

  const filtered = useMemo(() => {
    let result = tasks;
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(t =>
        t.title.toLowerCase().includes(q) ||
        (t.description ?? "").toLowerCase().includes(q) ||
        (t.comments ?? []).some(c => c.toLowerCase().includes(q)) ||
        t.category.toLowerCase().includes(q) ||
        t.tags.some(tag => tag.toLowerCase().includes(q)) ||
        (t.assignees ?? []).some(a => a.name.toLowerCase().includes(q))
      );
    }
    if (filterFrom || filterTo) {
      const from = filterFrom || "0000-01-01";
      const to = filterTo || "9999-12-31";
      result = result.filter(t => t.startDate <= to && t.endDate >= from);
    }
    if (commFilter === "hide") result = result.filter(t => !t.isCommunication);
    if (commFilter === "only") result = result.filter(t => t.isCommunication);
    return result;
  }, [tasks, search, filterFrom, filterTo, commFilter]);

  const todayTasks = useMemo(() =>
    filtered.filter(t => {
      if (t.status === "done") return false;
      const s = parseISO(t.startDate), e = parseISO(t.endDate);
      return !isNaN(s.getTime()) && !isNaN(e.getTime()) && isWithinInterval(today, { start: s, end: e });
    }),
  [filtered, today]);

  const deletedTasks = useMemo(() => filtered.filter(t => t.status === "deleted"), [filtered]);

  const overdueTasks = useMemo(() => {
    const todayStr = format(today, "yyyy-MM-dd");
    return filtered.filter(t => t.status === "overdue" || (t.status !== "done" && t.endDate < todayStr));
  }, [filtered, today]);

  const getColTasks = (status: KanbanStatus) => {
    if (status === "overdue") return overdueTasks;
    if (status === "deleted") return deletedTasks;
    return filtered.filter(t => t.status === status && t.status !== "overdue" && t.status !== "deleted");
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, taskId: string) => {
    e.dataTransfer.setData("taskId", taskId); e.dataTransfer.effectAllowed = "move"; setDraggedTaskId(taskId);
  };
  const handleDragEnd = () => { setDraggedTaskId(null); setDragOverColumn(null); };
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, col: ColId) => {
    e.preventDefault(); e.dataTransfer.dropEffect = "move";
    if (dragOverColumn !== col) setDragOverColumn(col);
  };
  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverColumn(null);
  };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>, col: ColId) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData("taskId");
    if (taskId && col !== TODAY_COL_ID && col !== OVERDUE_COL_ID && col !== DELETED_COL_ID) onUpdateStatus(taskId, col as KanbanStatus);
    setDraggedTaskId(null); setDragOverColumn(null);
  };
  const toggleCol = (id: ColId) => {
    setHiddenCols(prev => {
      const next = new Set(prev);
      if (!prev.has(id)) { if (ALL_COLUMNS.length - prev.size <= 1) return prev; next.add(id); }
      else { next.delete(id); }
      return next;
    });
  };
  const visibleColumns = ALL_COLUMNS.filter(c => !hiddenCols.has(c.id));
  const hasActiveFilters = search || filterFrom || filterTo;

  return (
    <div className="flex-1 overflow-auto flex flex-col">
      {/* Filter bar */}
      <div className="px-5 pt-4 pb-2 flex-shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 bg-white flex-1 min-w-0 max-w-sm shadow-sm">
            <Search className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Поиск задач..." className="flex-1 text-sm outline-none bg-transparent min-w-0" />
            {search && <button onClick={() => setSearch("")} className="text-gray-400 hover:text-gray-600"><X className="w-3.5 h-3.5" /></button>}
          </div>
          <button onClick={() => setShowFilters(p => !p)} className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors shadow-sm ${showFilters || hasActiveFilters ? "bg-blue-50 border-blue-200 text-blue-600" : "bg-white border-gray-200 text-gray-500 hover:bg-gray-50"}`}>
            <Filter className="w-3.5 h-3.5" />Фильтр{hasActiveFilters ? " ●" : ""}
          </button>
          {/* Comm filter */}
          <div className="flex rounded-xl overflow-hidden border border-gray-200 shadow-sm text-xs">
            {(["all","hide","only"] as const).map(v => (
              <button key={v} onClick={() => setCommFilter(v)} className={`px-2.5 py-2 font-medium transition-colors ${commFilter === v ? "bg-blue-500 text-white" : "bg-white text-gray-500 hover:bg-gray-50"}`}>
                {v === "all" ? "Все" : v === "hide" ? "Без комм." : "Только комм."}
              </button>
            ))}
          </div>
          {/* Column toggles */}
          <div className="flex gap-1 flex-wrap">
            {ALL_COLUMNS.map(col => (
              <button key={col.id} onClick={() => toggleCol(col.id)} className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors border shadow-sm"
                style={hiddenCols.has(col.id) ? { backgroundColor: "#F9FAFB", color: "#9CA3AF", borderColor: "#E5E7EB" } : { backgroundColor: col.bg, color: col.color, borderColor: col.color + "40" }}>
                {hiddenCols.has(col.id) ? <Eye className="w-3 h-3" /> : null}
                {col.label}
              </button>
            ))}
          </div>
        </div>
        {showFilters && (
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <input type="date" value={filterFrom} onChange={e => setFilterFrom(e.target.value)} className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs bg-white shadow-sm outline-none" placeholder="От" />
            <span className="text-gray-400 text-xs">—</span>
            <input type="date" value={filterTo} onChange={e => setFilterTo(e.target.value)} className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs bg-white shadow-sm outline-none" placeholder="До" />
            {(filterFrom || filterTo) && <button onClick={() => { setFilterFrom(""); setFilterTo(""); }} className="text-xs text-red-400 hover:text-red-600 px-2 py-1.5 rounded-xl hover:bg-red-50 transition-colors">Сбросить</button>}
          </div>
        )}
      </div>

      {/* Columns */}
      <div className="flex-1 overflow-auto">
        <div className="flex gap-3 p-4 min-h-full" style={{ minWidth: `${visibleColumns.length * 320}px` }}>
          {visibleColumns.map(col => {
            const isVirtual = col.id === TODAY_COL_ID || col.id === OVERDUE_COL_ID || col.id === DELETED_COL_ID;
            const colTasks = col.id === TODAY_COL_ID ? todayTasks : col.id === OVERDUE_COL_ID ? overdueTasks : col.id === DELETED_COL_ID ? deletedTasks : getColTasks(col.id as KanbanStatus);
            return (
              <KanbanColumn key={col.id} col={col} colTasks={colTasks}
                isDragOver={dragOverColumn === col.id} draggedTaskId={draggedTaskId}
                onDragOver={e => handleDragOver(e, col.id)} onDragLeave={handleDragLeave}
                onDrop={e => handleDrop(e, col.id)}
                onAdd={() => onAdd(isVirtual ? "todo" : col.id as KanbanStatus)}
                onEdit={onEdit} onDelete={onDelete}
                onDragStart={handleDragStart} onDragEnd={handleDragEnd}
                isVirtual={isVirtual}
                onCardClick={task => setDetailTask(task)}
              />
            );
          })}
        </div>
      </div>

      {/* Task detail popup */}
      {detailTask && (
        <TaskDetailPopup
          task={detailTask}
          onClose={() => setDetailTask(null)}
          onEdit={() => { onEdit(detailTask); setDetailTask(null); }}
        />
      )}
    </div>
  );
}

// ── Kanban Column ──────────────────────────────────────────────
function KanbanColumn({ col, colTasks, isDragOver, draggedTaskId, onDragOver, onDragLeave, onDrop, onAdd, onEdit, onDelete, onDragStart, onDragEnd, isVirtual, onCardClick }: {
  col: { id: ColId; label: string; color: string; bg: string; lightBg: string };
  colTasks: Task[]; isDragOver: boolean; draggedTaskId: string | null;
  onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>) => void;
  onAdd: () => void; onEdit: (t: Task) => void; onDelete: (id: string) => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onDragEnd: () => void; isVirtual?: boolean;
  onCardClick: (t: Task) => void;
}) {
  return (
    <div className="flex flex-col rounded-2xl overflow-hidden flex-shrink-0" style={{ minWidth: "33vw", flex: "1 0 33vw" }}>
      <div className="flex items-center justify-between px-4 py-3 flex-shrink-0" style={{ backgroundColor: col.bg }}>
        <div className="flex items-center gap-2">
          {isVirtual && <Star className="w-3.5 h-3.5" style={{ color: col.color }} />}
          <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: col.color }} />
          <span className="text-sm font-semibold" style={{ color: col.color }}>{col.label}</span>
          <span className="text-xs px-1.5 py-0.5 rounded-full font-bold" style={{ backgroundColor: col.color + "28", color: col.color }}>{colTasks.length}</span>
        </div>
        {!isVirtual && (
          <button onClick={onAdd} className="w-6 h-6 rounded-lg flex items-center justify-center transition-opacity hover:opacity-70" style={{ backgroundColor: col.color + "28", color: col.color }}>
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="flex-1 flex flex-col gap-2.5 p-3 transition-all overflow-y-auto"
        style={{ backgroundColor: isDragOver ? col.lightBg : "#F8FAFC", border: isDragOver ? `2px dashed ${col.color}80` : "2px solid transparent", borderTop: "none", borderRadius: "0 0 16px 16px", minHeight: "120px" }}
        onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
        {colTasks.length === 0 && (
          <div className="flex-1 flex items-center justify-center py-8">
            <p className="text-xs text-gray-400 text-center">{isDragOver ? "Отпустите здесь" : isVirtual ? "Нет активных задач сегодня" : "Перетащите задачу сюда"}</p>
          </div>
        )}
        {colTasks.map(task => (
          <KanbanCard key={task.id} task={task} isDragging={draggedTaskId === task.id}
            onEdit={() => onEdit(task)} onDelete={() => onDelete(task.id)}
            onDragStart={e => onDragStart(e, task.id)} onDragEnd={onDragEnd}
            onClick={() => onCardClick(task)}
          />
        ))}
      </div>
    </div>
  );
}

// ── Kanban Card ────────────────────────────────────────────────
function KanbanCard({ task, isDragging, onEdit, onDelete, onDragStart, onDragEnd, onClick }: {
  task: Task; isDragging: boolean;
  onEdit: () => void; onDelete: () => void; onClick: () => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>) => void; onDragEnd: () => void;
}) {
  const duration = differenceInDays(parseISO(task.endDate), parseISO(task.startDate)) + 1;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const isOverdue = parseISO(task.endDate) < today && task.status !== "done";
  const col = KANBAN_COLUMNS.find(c => c.id === task.status);
  const comments = task.comments ?? (task.description ? [task.description] : []);

  return (
    <div
      draggable onDragStart={onDragStart} onDragEnd={onDragEnd}
      onClick={onClick}
      className={`bg-white rounded-xl border border-gray-100 group transition-all select-none ${isDragging ? "opacity-30 scale-95 shadow-none" : "shadow-sm hover:shadow-md hover:-translate-y-0.5 cursor-pointer"}`}
      style={{ borderLeft: `4px solid ${task.color}` }}
    >
      <div className="p-3">
        <div className="flex items-start justify-between gap-1.5 mb-1">
          <p className="text-sm text-gray-800 flex-1 leading-snug font-medium">{task.title}</p>
          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 mt-0.5">
            {/* Edit — blue border style */}
            <button onClick={e => { e.stopPropagation(); onEdit(); }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg border-2 border-blue-400 text-blue-500 text-xs font-semibold hover:bg-blue-500 hover:text-white transition-all">
              <Edit2 className="w-3 h-3" />
            </button>
            <button onClick={e => { e.stopPropagation(); onDelete(); }}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-300 border border-gray-200 hover:text-red-500 hover:border-red-300 hover:bg-red-50 transition-all">
              <Trash2 className="w-3 h-3" />
            </button>
            <button
              onClick={e => { e.stopPropagation(); const url = `${window.location.origin}${window.location.pathname}?task=${task.id}`; navigator.clipboard.writeText(url); }}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-300 border border-gray-200 hover:text-blue-500 hover:border-blue-300 hover:bg-blue-50 transition-all"
              title="Скопировать ссылку">
              <Copy className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Badges */}
        <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
          {task.priority === "urgent" && <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-600 font-semibold" style={{ fontSize: "10px" }}><Zap className="w-2.5 h-2.5" />Срочно</span>}
          {(task.priority === "overdue" || task.status === "overdue") && <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-100 text-red-600 font-semibold" style={{ fontSize: "10px" }}><AlertOctagon className="w-2.5 h-2.5" />Просрочена</span>}
          {task.isCommunication && task.saleMade && <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-green-100 text-green-600 font-semibold" style={{ fontSize: "10px" }}><DollarSign className="w-2.5 h-2.5" />Продажа</span>}
          {task.isCommunication && <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-500 font-medium" style={{ fontSize: "10px" }}>💬 Комм.</span>}
        </div>

        {task.category && <p className="text-gray-400 mb-1.5" style={{ fontSize: "11px" }}>{task.category}</p>}

        {task.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-1.5">
            {task.tags.slice(0, 3).map(tag => (
              <span key={tag} className="px-1.5 py-0.5 rounded" style={{ backgroundColor: task.color + "18", color: task.color, fontSize: "10px", fontWeight: 500 }}>#{tag}</span>
            ))}
            {task.tags.length > 3 && <span className="text-gray-400" style={{ fontSize: "10px" }}>+{task.tags.length - 3}</span>}
          </div>
        )}

        <div className={`flex items-center gap-1.5 mt-1 ${isOverdue ? "text-red-400" : "text-gray-400"}`}>
          <Calendar className="w-3 h-3 flex-shrink-0" />
          <span style={{ fontSize: "11px" }}>{formatShortDate(task.startDate)} → {formatShortDate(task.endDate)}</span>
          <span className="text-gray-200">·</span>
          <span style={{ fontSize: "11px" }}>{pluralizeDays(duration)}</span>
        </div>

        {(task.assignees ?? []).length > 0 && (
          <div className="flex items-center gap-1 mt-1.5">
            {task.assignees!.map(a => (
              <span key={a.id} className="text-xs px-1.5 py-0.5 rounded-full text-white font-medium" style={{ backgroundColor: a.color, fontSize: "10px" }}>{a.name}</span>
            ))}
          </div>
        )}

        {/* Comment preview */}
        {comments.length > 0 && (
          <p className="mt-1.5 text-gray-400 leading-relaxed truncate" style={{ fontSize: "11px" }}>
            💬 {comments[0]}
          </p>
        )}

        {/* "Click to view" hint */}
        <p className="mt-1 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" style={{ fontSize: "10px" }}>
          Нажмите для просмотра
        </p>
      </div>
    </div>
  );
}
