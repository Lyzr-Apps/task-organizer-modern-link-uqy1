'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Progress } from '@/components/ui/progress'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Textarea } from '@/components/ui/textarea'
import {
  FiPlus, FiEdit2, FiTrash2, FiCheck, FiCheckCircle, FiCalendar,
  FiClock, FiAlertTriangle, FiTrendingUp, FiMessageSquare, FiSend,
  FiX, FiSearch, FiChevronLeft, FiChevronRight, FiRepeat,
  FiLink, FiLock, FiLayout, FiBarChart2, FiList, FiTag
} from 'react-icons/fi'
import { format, isBefore, addDays, addWeeks, addMonths, startOfWeek, parseISO } from 'date-fns'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, PieChart, Pie, Cell, Tooltip as RechartsTooltip } from 'recharts'

// --- Constants ---
const AGENT_ID = '699eb485beec997879afca35'

// --- Interfaces ---
interface Task {
  id: string;
  name: string;
  description: string;
  category: string;
  dueDate: string;
  dueTime: string;
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  recurrence: 'None' | 'Daily' | 'Weekly' | 'Monthly';
  dependsOn: string[];
  completed: boolean;
  createdAt: string;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  recommendations?: Array<{ task_name: string; reason: string; priority: string; suggested_action: string }>;
  overdue_tasks?: Array<{ task_name: string; days_overdue: string; suggested_new_date: string }>;
  timestamp: Date;
}

// --- Seed Data ---
const SEED_TASKS: Task[] = [
  { id: '1', name: 'Prepare quarterly report', description: 'Compile Q4 metrics and financial summary', category: 'Work', dueDate: '2026-02-26', dueTime: '17:00', priority: 'High', recurrence: 'None', dependsOn: [], completed: false, createdAt: '2026-02-24T10:00:00Z' },
  { id: '2', name: 'Morning yoga session', description: '30-minute yoga routine', category: 'Health', dueDate: '2026-02-25', dueTime: '07:00', priority: 'Medium', recurrence: 'Daily', dependsOn: [], completed: false, createdAt: '2026-02-24T10:00:00Z' },
  { id: '3', name: 'Review pull requests', description: 'Review pending PRs on main repository', category: 'Work', dueDate: '2026-02-25', dueTime: '14:00', priority: 'Urgent', recurrence: 'None', dependsOn: [], completed: false, createdAt: '2026-02-24T10:00:00Z' },
  { id: '4', name: 'Grocery shopping', description: 'Buy weekly groceries - fruits, vegetables, protein', category: 'Personal', dueDate: '2026-02-27', dueTime: '10:00', priority: 'Low', recurrence: 'Weekly', dependsOn: [], completed: false, createdAt: '2026-02-24T10:00:00Z' },
  { id: '5', name: 'Team standup meeting', description: 'Daily sync with development team', category: 'Work', dueDate: '2026-02-25', dueTime: '09:30', priority: 'High', recurrence: 'Daily', dependsOn: [], completed: true, createdAt: '2026-02-24T10:00:00Z' },
  { id: '6', name: 'Submit report to client', description: 'Send the quarterly report after review', category: 'Work', dueDate: '2026-02-28', dueTime: '12:00', priority: 'High', recurrence: 'None', dependsOn: ['1'], completed: false, createdAt: '2026-02-24T10:00:00Z' },
]

// --- Helpers ---
function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9)
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) => i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part)
}

function isOverdue(task: Task): boolean {
  if (task.completed) return false
  try {
    const dueDateTime = new Date(`${task.dueDate}T${task.dueTime || '23:59'}`)
    return isBefore(dueDateTime, new Date())
  } catch {
    return false
  }
}

function getPriorityValue(p: string): number {
  switch (p) {
    case 'Urgent': return 4
    case 'High': return 3
    case 'Medium': return 2
    case 'Low': return 1
    default: return 0
  }
}

function getPriorityClasses(priority: string): string {
  switch (priority) {
    case 'Urgent': return 'bg-destructive text-destructive-foreground'
    case 'High': return 'bg-accent text-accent-foreground'
    case 'Medium': return 'bg-primary text-primary-foreground'
    case 'Low': return 'bg-secondary text-secondary-foreground'
    default: return 'bg-muted text-muted-foreground'
  }
}

// --- ErrorBoundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Sub-Components ---

function StatCard({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string | number; accent?: boolean }) {
  return (
    <Card className={cn('shadow-sm border-border/30', accent && 'border-accent/50')}>
      <CardContent className="p-4 flex items-center gap-3">
        <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center shrink-0', accent ? 'bg-accent/15 text-accent' : 'bg-primary/10 text-primary')}>
          {icon}
        </div>
        <div>
          <p className="text-xs text-muted-foreground font-sans">{label}</p>
          <p className="text-xl font-semibold font-serif">{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function TaskCard({
  task,
  allTasks,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: Task;
  allTasks: Task[];
  onToggle: (id: string) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
}) {
  const overdue = isOverdue(task)
  const blockedByNames = Array.isArray(task.dependsOn)
    ? task.dependsOn
        .map((depId) => {
          const dep = allTasks.find((t) => t.id === depId)
          return dep && !dep.completed ? dep.name : null
        })
        .filter(Boolean)
    : []
  const isBlocked = blockedByNames.length > 0

  return (
    <Card className={cn('shadow-sm border-border/30 transition-all duration-200 hover:shadow-md', task.completed && 'opacity-60', overdue && !task.completed && 'border-destructive/40')}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div className="pt-0.5">
            <Checkbox
              checked={task.completed}
              onCheckedChange={() => onToggle(task.id)}
              disabled={isBlocked}
              className="border-border"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={cn('text-base font-medium font-serif', task.completed && 'line-through text-muted-foreground')}>
                {task.name}
              </span>
              <Badge className={cn('text-[10px] px-2 py-0 border-0', getPriorityClasses(task.priority))}>
                {task.priority}
              </Badge>
              {overdue && !task.completed && (
                <Badge variant="destructive" className="text-[10px] px-2 py-0">
                  Overdue
                </Badge>
              )}
            </div>
            {task.description && (
              <p className="text-sm text-muted-foreground mt-1 font-sans line-clamp-2">{task.description}</p>
            )}
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              <span className="flex items-center gap-1 text-xs text-muted-foreground font-sans">
                <FiCalendar className="w-3 h-3" />
                {task.dueDate}
              </span>
              {task.dueTime && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground font-sans">
                  <FiClock className="w-3 h-3" />
                  {task.dueTime}
                </span>
              )}
              <span className="flex items-center gap-1 text-xs text-muted-foreground font-sans">
                <FiTag className="w-3 h-3" />
                {task.category}
              </span>
              {task.recurrence !== 'None' && (
                <span className="flex items-center gap-1 text-xs text-primary font-sans">
                  <FiRepeat className="w-3 h-3" />
                  {task.recurrence}
                </span>
              )}
              {Array.isArray(task.dependsOn) && task.dependsOn.length > 0 && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className={cn('flex items-center gap-1 text-xs font-sans cursor-help', isBlocked ? 'text-destructive' : 'text-primary')}>
                        {isBlocked ? <FiLock className="w-3 h-3" /> : <FiLink className="w-3 h-3" />}
                        {isBlocked ? 'Blocked' : 'Has deps'}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="text-xs">
                        {isBlocked ? `Blocked by: ${blockedByNames.join(', ')}` : 'All dependencies completed'}
                      </p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground" onClick={() => onEdit(task)}>
              <FiEdit2 className="w-3.5 h-3.5" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => onDelete(task.id)}>
              <FiTrash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function RecommendationCard({ rec }: { rec: { task_name: string; reason: string; priority: string; suggested_action: string } }) {
  return (
    <div className="border border-border/30 rounded-lg p-3 bg-card/50 mt-1">
      <div className="flex items-center gap-2 mb-1">
        <span className="font-medium text-sm font-serif">{rec?.task_name ?? 'Task'}</span>
        <Badge className={cn('text-[10px] px-2 py-0 border-0', getPriorityClasses(rec?.priority ?? ''))}>{rec?.priority ?? 'N/A'}</Badge>
      </div>
      <p className="text-xs text-muted-foreground font-sans mb-1">{rec?.reason ?? ''}</p>
      <p className="text-xs font-sans"><span className="font-medium">Action:</span> {rec?.suggested_action ?? ''}</p>
    </div>
  )
}

function OverdueTaskCard({ item }: { item: { task_name: string; days_overdue: string; suggested_new_date: string } }) {
  return (
    <div className="border border-destructive/30 rounded-lg p-3 bg-destructive/5 mt-1">
      <div className="flex items-center gap-2 mb-1">
        <FiAlertTriangle className="w-3.5 h-3.5 text-destructive" />
        <span className="font-medium text-sm font-serif">{item?.task_name ?? 'Task'}</span>
      </div>
      <p className="text-xs text-muted-foreground font-sans">{item?.days_overdue ?? '?'} days overdue</p>
      <p className="text-xs font-sans"><span className="font-medium">Suggested date:</span> {item?.suggested_new_date ?? 'N/A'}</p>
    </div>
  )
}

// --- Main Page ---
export default function Page() {
  const [tasks, setTasks] = useState<Task[]>(SEED_TASKS)
  const [categories, setCategories] = useState<string[]>(['All', 'Work', 'Personal', 'Health'])
  const [activeCategory, setActiveCategory] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState('priority')
  const [filterPriority, setFilterPriority] = useState('All')
  const [filterStatus, setFilterStatus] = useState('All')
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [showAssistant, setShowAssistant] = useState(false)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [activeView, setActiveView] = useState('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState('')
  const [newCategoryInput, setNewCategoryInput] = useState('')
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false)

  const emptyForm = {
    name: '',
    description: '',
    category: 'Work',
    dueDate: '',
    dueTime: '',
    priority: 'Medium' as Task['priority'],
    recurrence: 'None' as Task['recurrence'],
    dependsOn: [] as string[],
  }
  const [formData, setFormData] = useState(emptyForm)
  const [formNewCategory, setFormNewCategory] = useState('')
  const [showFormNewCategory, setShowFormNewCategory] = useState(false)

  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages])

  useEffect(() => {
    if (statusMessage) {
      const timer = setTimeout(() => setStatusMessage(''), 3000)
      return () => clearTimeout(timer)
    }
  }, [statusMessage])

  // --- Today reference ---
  const [todayStr, setTodayStr] = useState('2026-02-25')
  useEffect(() => {
    setTodayStr(format(new Date(), 'yyyy-MM-dd'))
  }, [])

  // --- Computed values ---
  const todayTasks = tasks.filter((t) => t.dueDate === todayStr && !t.completed)
  const overdueTasks = tasks.filter((t) => isOverdue(t))
  const totalCompleted = tasks.filter((t) => t.completed).length
  const overallProgress = tasks.length > 0 ? Math.round((totalCompleted / tasks.length) * 100) : 0

  const completedThisWeekCount = tasks.filter((t) => {
    if (!t.completed) return false
    return t.dueDate >= format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd') && t.dueDate <= todayStr
  }).length

  const filteredTasks = tasks.filter((t) => {
    if (activeCategory !== 'All' && t.category !== activeCategory) return false
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      if (!t.name.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) return false
    }
    if (filterPriority !== 'All' && t.priority !== filterPriority) return false
    if (filterStatus === 'Active' && t.completed) return false
    if (filterStatus === 'Completed' && !t.completed) return false
    if (filterStatus === 'Overdue' && !isOverdue(t)) return false
    return true
  }).sort((a, b) => {
    if (sortBy === 'priority') return getPriorityValue(b.priority) - getPriorityValue(a.priority)
    if (sortBy === 'dueDate') return a.dueDate.localeCompare(b.dueDate)
    return b.createdAt.localeCompare(a.createdAt)
  })

  const categoryCounts: Record<string, number> = {}
  categories.forEach((cat) => {
    categoryCounts[cat] = cat === 'All'
      ? tasks.filter((t) => !t.completed).length
      : tasks.filter((t) => t.category === cat && !t.completed).length
  })

  const quickCounts = {
    today: todayTasks.length,
    upcoming: tasks.filter((t) => !t.completed && t.dueDate > todayStr).length,
    overdue: overdueTasks.length,
    completed: totalCompleted,
  }

  // --- Handlers ---
  const handleToggleComplete = useCallback((id: string) => {
    setTasks((prev) => {
      const task = prev.find((t) => t.id === id)
      if (!task) return prev

      const updated = prev.map((t) => t.id === id ? { ...t, completed: !t.completed } : t)

      if (!task.completed && task.recurrence !== 'None') {
        let nextDate: Date
        try {
          nextDate = parseISO(task.dueDate)
        } catch {
          return updated
        }
        if (task.recurrence === 'Daily') nextDate = addDays(nextDate, 1)
        else if (task.recurrence === 'Weekly') nextDate = addWeeks(nextDate, 1)
        else if (task.recurrence === 'Monthly') nextDate = addMonths(nextDate, 1)
        const newTask: Task = {
          ...task,
          id: generateId(),
          dueDate: format(nextDate, 'yyyy-MM-dd'),
          completed: false,
          createdAt: new Date().toISOString(),
        }
        return [...updated, newTask]
      }
      return updated
    })
    setStatusMessage('Task updated')
  }, [])

  const handleDeleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id).map((t) => ({
      ...t,
      dependsOn: Array.isArray(t.dependsOn) ? t.dependsOn.filter((depId) => depId !== id) : [],
    })))
    setStatusMessage('Task deleted')
  }, [])

  const handleOpenAdd = () => {
    setEditingTask(null)
    setFormData(emptyForm)
    setShowFormNewCategory(false)
    setFormNewCategory('')
    setShowAddModal(true)
  }

  const handleOpenEdit = (task: Task) => {
    setEditingTask(task)
    setFormData({
      name: task.name,
      description: task.description,
      category: task.category,
      dueDate: task.dueDate,
      dueTime: task.dueTime,
      priority: task.priority,
      recurrence: task.recurrence,
      dependsOn: Array.isArray(task.dependsOn) ? task.dependsOn : [],
    })
    setShowFormNewCategory(false)
    setFormNewCategory('')
    setShowAddModal(true)
  }

  const handleSaveTask = () => {
    if (!formData.name.trim()) {
      setStatusMessage('Task name is required')
      return
    }
    if (!formData.dueDate) {
      setStatusMessage('Due date is required')
      return
    }

    let finalCategory = formData.category
    if (showFormNewCategory && formNewCategory.trim()) {
      finalCategory = formNewCategory.trim()
      if (!categories.includes(finalCategory)) {
        setCategories((prev) => [...prev, finalCategory])
      }
    }

    if (editingTask) {
      setTasks((prev) => prev.map((t) =>
        t.id === editingTask.id
          ? { ...t, ...formData, category: finalCategory }
          : t
      ))
      setStatusMessage('Task updated')
    } else {
      const newTask: Task = {
        id: generateId(),
        name: formData.name.trim(),
        description: formData.description,
        category: finalCategory,
        dueDate: formData.dueDate,
        dueTime: formData.dueTime || '09:00',
        priority: formData.priority,
        recurrence: formData.recurrence,
        dependsOn: formData.dependsOn,
        completed: false,
        createdAt: new Date().toISOString(),
      }
      setTasks((prev) => [...prev, newTask])
      setStatusMessage('Task created')
    }
    setShowAddModal(false)
    setEditingTask(null)
  }

  const handleAddCategory = () => {
    if (newCategoryInput.trim() && !categories.includes(newCategoryInput.trim())) {
      setCategories((prev) => [...prev, newCategoryInput.trim()])
      setNewCategoryInput('')
      setShowNewCategoryInput(false)
      setStatusMessage('Category added')
    }
  }

  const handleSendChat = async () => {
    if (!chatInput.trim()) return

    const userMsg: ChatMessage = { role: 'user', content: chatInput, timestamp: new Date() }
    setChatMessages((prev) => [...prev, userMsg])
    const currentInput = chatInput
    setChatInput('')
    setChatLoading(true)
    setActiveAgentId(AGENT_ID)

    try {
      const taskContext = tasks.map((t) => ({
        name: t.name,
        category: t.category,
        priority: t.priority,
        dueDate: t.dueDate,
        dueTime: t.dueTime,
        completed: t.completed,
        recurrence: t.recurrence,
        dependsOn: Array.isArray(t.dependsOn) ? t.dependsOn.map((dId) => tasks.find((tt) => tt.id === dId)?.name || 'Unknown') : [],
      }))

      const fullMessage = `Current Tasks:\n${JSON.stringify(taskContext, null, 2)}\n\nUser Question: ${currentInput}`
      const result = await callAIAgent(fullMessage, AGENT_ID)

      if (result.success) {
        const agentResult = result?.response?.result
        const assistantMsg: ChatMessage = {
          role: 'assistant',
          content: agentResult?.message || agentResult?.summary || 'I analyzed your tasks.',
          recommendations: Array.isArray(agentResult?.recommendations) ? agentResult.recommendations : [],
          overdue_tasks: Array.isArray(agentResult?.overdue_tasks) ? agentResult.overdue_tasks : [],
          timestamp: new Date(),
        }
        setChatMessages((prev) => [...prev, assistantMsg])
      } else {
        setChatMessages((prev) => [...prev, { role: 'assistant' as const, content: result?.error || 'Sorry, I could not process your request. Please try again.', timestamp: new Date() }])
      }
    } catch {
      setChatMessages((prev) => [...prev, { role: 'assistant' as const, content: 'An error occurred. Please try again.', timestamp: new Date() }])
    } finally {
      setChatLoading(false)
      setActiveAgentId(null)
    }
  }

  // --- Analytics Data ---
  const categoryProgressData = categories.filter((c) => c !== 'All').map((cat) => {
    const catTasks = tasks.filter((t) => t.category === cat)
    const catCompleted = catTasks.filter((t) => t.completed).length
    return { name: cat, total: catTasks.length, completed: catCompleted, percent: catTasks.length > 0 ? Math.round((catCompleted / catTasks.length) * 100) : 0 }
  })

  const priorityData = [
    { name: 'Low', count: tasks.filter((t) => t.priority === 'Low').length, fill: 'hsl(35, 20%, 88%)' },
    { name: 'Medium', count: tasks.filter((t) => t.priority === 'Medium').length, fill: 'hsl(27, 61%, 26%)' },
    { name: 'High', count: tasks.filter((t) => t.priority === 'High').length, fill: 'hsl(43, 75%, 38%)' },
    { name: 'Urgent', count: tasks.filter((t) => t.priority === 'Urgent').length, fill: 'hsl(0, 84%, 60%)' },
  ]

  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const weeklyData = weekDays.map((day, i) => {
    const ws = startOfWeek(new Date(), { weekStartsOn: 1 })
    const dayDate = format(addDays(ws, i), 'yyyy-MM-dd')
    return { day, completed: tasks.filter((t) => t.completed && t.dueDate === dayDate).length }
  })

  const taskChains = tasks.filter((t) => Array.isArray(t.dependsOn) && t.dependsOn.length > 0).map((t) => ({
    task: t,
    dependencies: t.dependsOn.map((depId) => tasks.find((tt) => tt.id === depId)).filter(Boolean) as Task[],
  }))

  const incompleteTasks = tasks.filter((t) => !t.completed)

  return (
    <ErrorBoundary>
      <TooltipProvider>
        <div className="min-h-screen bg-background text-foreground flex">
          {/* Status Message */}
          {statusMessage && (
            <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-primary text-primary-foreground px-5 py-2.5 rounded-lg shadow-lg text-sm font-sans">
              {statusMessage}
            </div>
          )}

          {/* === LEFT SIDEBAR === */}
          <aside className={cn('h-screen sticky top-0 bg-card border-r border-border/30 flex flex-col transition-all duration-300 shrink-0', sidebarCollapsed ? 'w-16' : 'w-64')}>
            <div className="p-4 flex items-center justify-between">
              {!sidebarCollapsed && (
                <h1 className="text-2xl font-bold font-serif tracking-wide text-foreground">TaskFlow</h1>
              )}
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
                {sidebarCollapsed ? <FiChevronRight className="w-4 h-4" /> : <FiChevronLeft className="w-4 h-4" />}
              </Button>
            </div>

            <Separator className="bg-border/20" />

            {!sidebarCollapsed && (
              <ScrollArea className="flex-1 p-3">
                {/* Navigation */}
                <div className="mb-4">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-2 px-2">Navigation</p>
                  <button onClick={() => setActiveView('dashboard')} className={cn('w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-sans transition-colors', activeView === 'dashboard' ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted text-muted-foreground')}>
                    <FiLayout className="w-4 h-4" />
                    Dashboard
                  </button>
                  <button onClick={() => setActiveView('progress')} className={cn('w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-sans transition-colors', activeView === 'progress' ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted text-muted-foreground')}>
                    <FiBarChart2 className="w-4 h-4" />
                    Progress & Analytics
                  </button>
                </div>

                <Separator className="bg-border/20 mb-4" />

                {/* Categories */}
                <div className="mb-4">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-2 px-2">Categories</p>
                  {categories.map((cat) => (
                    <button key={cat} onClick={() => { setActiveCategory(cat); setActiveView('dashboard') }} className={cn('w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-sans transition-colors', activeCategory === cat && activeView === 'dashboard' ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted text-muted-foreground')}>
                      <span className="flex items-center gap-2">
                        <FiTag className="w-3.5 h-3.5" />
                        {cat}
                      </span>
                      <Badge variant="secondary" className="text-[10px] h-5 min-w-[20px] justify-center">{categoryCounts[cat] ?? 0}</Badge>
                    </button>
                  ))}
                  {showNewCategoryInput ? (
                    <div className="flex gap-1 mt-1 px-1">
                      <Input className="h-7 text-xs" placeholder="Name" value={newCategoryInput} onChange={(e) => setNewCategoryInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleAddCategory() }} />
                      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={handleAddCategory}><FiCheck className="w-3 h-3" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => { setShowNewCategoryInput(false); setNewCategoryInput('') }}><FiX className="w-3 h-3" /></Button>
                    </div>
                  ) : (
                    <button onClick={() => setShowNewCategoryInput(true)} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-sans text-muted-foreground hover:bg-muted transition-colors">
                      <FiPlus className="w-3.5 h-3.5" />
                      Add Category
                    </button>
                  )}
                </div>

                <Separator className="bg-border/20 mb-4" />

                {/* Quick Filters */}
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-2 px-2">Quick Filters</p>
                  <button onClick={() => { setFilterStatus('All'); setActiveCategory('All'); setActiveView('dashboard'); setSearchQuery(''); setFilterPriority('All') }} className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-sans text-muted-foreground hover:bg-muted transition-colors">
                    <span className="flex items-center gap-2"><FiCalendar className="w-3.5 h-3.5" /> Today</span>
                    <Badge variant="secondary" className="text-[10px] h-5 min-w-[20px] justify-center">{quickCounts.today}</Badge>
                  </button>
                  <button onClick={() => { setFilterStatus('All'); setActiveCategory('All'); setActiveView('dashboard') }} className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-sans text-muted-foreground hover:bg-muted transition-colors">
                    <span className="flex items-center gap-2"><FiClock className="w-3.5 h-3.5" /> Upcoming</span>
                    <Badge variant="secondary" className="text-[10px] h-5 min-w-[20px] justify-center">{quickCounts.upcoming}</Badge>
                  </button>
                  <button onClick={() => { setFilterStatus('Overdue'); setActiveCategory('All'); setActiveView('dashboard') }} className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-sans text-muted-foreground hover:bg-muted transition-colors">
                    <span className="flex items-center gap-2"><FiAlertTriangle className="w-3.5 h-3.5 text-destructive" /> Overdue</span>
                    <Badge variant="destructive" className="text-[10px] h-5 min-w-[20px] justify-center">{quickCounts.overdue}</Badge>
                  </button>
                  <button onClick={() => { setFilterStatus('Completed'); setActiveCategory('All'); setActiveView('dashboard') }} className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-sans text-muted-foreground hover:bg-muted transition-colors">
                    <span className="flex items-center gap-2"><FiCheckCircle className="w-3.5 h-3.5 text-primary" /> Completed</span>
                    <Badge variant="secondary" className="text-[10px] h-5 min-w-[20px] justify-center">{quickCounts.completed}</Badge>
                  </button>
                </div>
              </ScrollArea>
            )}

            {sidebarCollapsed && (
              <div className="flex-1 flex flex-col items-center gap-2 p-2 pt-4">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button onClick={() => setActiveView('dashboard')} className={cn('w-10 h-10 rounded-lg flex items-center justify-center transition-colors', activeView === 'dashboard' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted')}>
                      <FiLayout className="w-4 h-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right"><p>Dashboard</p></TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button onClick={() => setActiveView('progress')} className={cn('w-10 h-10 rounded-lg flex items-center justify-center transition-colors', activeView === 'progress' ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted')}>
                      <FiBarChart2 className="w-4 h-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right"><p>Analytics</p></TooltipContent>
                </Tooltip>
              </div>
            )}

            {/* Agent Info */}
            {!sidebarCollapsed && (
              <div className="p-3 border-t border-border/20">
                <div className="bg-muted/50 rounded-lg p-2.5">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans mb-1">Powered By</p>
                  <div className="flex items-center gap-2">
                    <div className={cn('w-2 h-2 rounded-full shrink-0', activeAgentId ? 'bg-accent animate-pulse' : 'bg-primary/40')} />
                    <span className="text-xs font-sans text-foreground">Task Assistant Agent</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground font-sans mt-0.5">AI prioritization & insights</p>
                </div>
              </div>
            )}
          </aside>

          {/* === MAIN CONTENT === */}
          <main className="flex-1 flex flex-col min-h-screen min-w-0">
            {/* Top Header */}
            <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border/20 px-6 py-3">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="relative flex-1 min-w-[180px] max-w-sm">
                  <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input className="pl-9 h-9 text-sm font-sans bg-muted/30 border-border/30" placeholder="Search tasks..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
                </div>
                <Button onClick={handleOpenAdd} className="h-9 gap-1.5 bg-primary text-primary-foreground font-sans text-sm">
                  <FiPlus className="w-4 h-4" />
                  Add Task
                </Button>
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger className="h-9 w-[140px] text-sm font-sans bg-muted/30 border-border/30">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="priority">Priority</SelectItem>
                    <SelectItem value="dueDate">Due Date</SelectItem>
                    <SelectItem value="created">Created</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filterPriority} onValueChange={setFilterPriority}>
                  <SelectTrigger className="h-9 w-[120px] text-sm font-sans bg-muted/30 border-border/30">
                    <SelectValue placeholder="Priority" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Priority</SelectItem>
                    <SelectItem value="Low">Low</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="High">High</SelectItem>
                    <SelectItem value="Urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filterStatus} onValueChange={setFilterStatus}>
                  <SelectTrigger className="h-9 w-[120px] text-sm font-sans bg-muted/30 border-border/30">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Status</SelectItem>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Completed">Completed</SelectItem>
                    <SelectItem value="Overdue">Overdue</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" size="icon" className={cn('h-9 w-9 border-border/30 shrink-0', showAssistant && 'bg-primary/10 text-primary border-primary/30')} onClick={() => setShowAssistant(!showAssistant)}>
                  <FiMessageSquare className="w-4 h-4" />
                </Button>
              </div>
            </header>

            {/* Content Area */}
            <div className="flex-1 flex min-h-0">
              <div className="flex-1 overflow-y-auto">
                {/* Dashboard View */}
                {activeView === 'dashboard' && (
                  <div className="p-6 space-y-6 max-w-5xl mx-auto">
                    {/* Summary Stats */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      <StatCard icon={<FiCalendar className="w-5 h-5" />} label="Tasks Today" value={todayTasks.length} />
                      <StatCard icon={<FiAlertTriangle className="w-5 h-5" />} label="Overdue" value={overdueTasks.length} accent={overdueTasks.length > 0} />
                      <StatCard icon={<FiCheckCircle className="w-5 h-5" />} label="Completed This Week" value={completedThisWeekCount} />
                      <StatCard icon={<FiTrendingUp className="w-5 h-5" />} label="Overall Progress" value={`${overallProgress}%`} />
                    </div>

                    {/* Category Tabs */}
                    <Tabs value={activeCategory} onValueChange={setActiveCategory}>
                      <TabsList className="bg-muted/50 h-9">
                        {categories.map((cat) => (
                          <TabsTrigger key={cat} value={cat} className="text-xs font-sans data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                            {cat} ({categoryCounts[cat] ?? 0})
                          </TabsTrigger>
                        ))}
                      </TabsList>
                    </Tabs>

                    {/* Task List */}
                    <div className="space-y-3">
                      {filteredTasks.length === 0 ? (
                        <Card className="shadow-sm border-border/30">
                          <CardContent className="p-8 text-center">
                            <FiList className="w-10 h-10 mx-auto text-muted-foreground/50 mb-3" />
                            <p className="text-muted-foreground font-sans text-sm">No tasks match your current filters.</p>
                            <Button onClick={handleOpenAdd} variant="outline" className="mt-4 gap-1.5 font-sans text-sm border-border/30">
                              <FiPlus className="w-4 h-4" />
                              Create a task
                            </Button>
                          </CardContent>
                        </Card>
                      ) : (
                        filteredTasks.map((task) => (
                          <TaskCard key={task.id} task={task} allTasks={tasks} onToggle={handleToggleComplete} onEdit={handleOpenEdit} onDelete={handleDeleteTask} />
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* Progress View */}
                {activeView === 'progress' && (
                  <div className="p-6 space-y-6 max-w-5xl mx-auto">
                    <h2 className="text-2xl font-semibold font-serif">Progress & Analytics</h2>

                    {/* Overall Progress */}
                    <Card className="shadow-sm border-border/30">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base font-serif">Overall Completion</CardTitle>
                      </CardHeader>
                      <CardContent className="pb-4">
                        <div className="flex items-center gap-4">
                          <Progress value={overallProgress} className="flex-1 h-3" />
                          <span className="text-lg font-semibold font-serif text-primary">{overallProgress}%</span>
                        </div>
                        <p className="text-xs text-muted-foreground font-sans mt-2">{totalCompleted} of {tasks.length} tasks completed</p>
                      </CardContent>
                    </Card>

                    {/* Category Progress */}
                    <Card className="shadow-sm border-border/30">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base font-serif">Category Progress</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-4 pb-4">
                        {categoryProgressData.map((cat) => (
                          <div key={cat.name}>
                            <div className="flex justify-between text-sm font-sans mb-1">
                              <span className="font-medium">{cat.name}</span>
                              <span className="text-muted-foreground">{cat.completed}/{cat.total} ({cat.percent}%)</span>
                            </div>
                            <Progress value={cat.percent} className="h-2" />
                          </div>
                        ))}
                        {categoryProgressData.length === 0 && (
                          <p className="text-sm text-muted-foreground font-sans">No categories with tasks yet.</p>
                        )}
                      </CardContent>
                    </Card>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {/* Priority Breakdown */}
                      <Card className="shadow-sm border-border/30">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base font-serif">Priority Breakdown</CardTitle>
                        </CardHeader>
                        <CardContent className="pb-4">
                          <div className="h-[220px]">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie data={priorityData.filter((d) => d.count > 0)} cx="50%" cy="50%" innerRadius={40} outerRadius={80} paddingAngle={3} dataKey="count" nameKey="name">
                                  {priorityData.filter((d) => d.count > 0).map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.fill} />
                                  ))}
                                </Pie>
                                <RechartsTooltip contentStyle={{ fontSize: '12px', fontFamily: 'sans-serif', borderRadius: '8px', border: '1px solid hsl(27, 61%, 26%)', background: 'hsl(35, 29%, 92%)' }} />
                              </PieChart>
                            </ResponsiveContainer>
                          </div>
                          <div className="flex flex-wrap gap-3 mt-2 justify-center">
                            {priorityData.map((d) => (
                              <div key={d.name} className="flex items-center gap-1.5 text-xs font-sans">
                                <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.fill }} />
                                <span>{d.name}: {d.count}</span>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>

                      {/* Weekly Trend */}
                      <Card className="shadow-sm border-border/30">
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base font-serif">Weekly Completion Trend</CardTitle>
                        </CardHeader>
                        <CardContent className="pb-4">
                          <div className="h-[220px]">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={weeklyData}>
                                <CartesianGrid strokeDasharray="3 3" stroke="hsl(35, 15%, 85%)" />
                                <XAxis dataKey="day" tick={{ fontSize: 11, fontFamily: 'sans-serif' }} />
                                <YAxis tick={{ fontSize: 11, fontFamily: 'sans-serif' }} allowDecimals={false} />
                                <RechartsTooltip contentStyle={{ fontSize: '12px', fontFamily: 'sans-serif', borderRadius: '8px', border: '1px solid hsl(27, 61%, 26%)', background: 'hsl(35, 29%, 92%)' }} />
                                <Bar dataKey="completed" fill="hsl(27, 61%, 26%)" radius={[4, 4, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </CardContent>
                      </Card>
                    </div>

                    {/* Dependency Map */}
                    <Card className="shadow-sm border-border/30">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base font-serif">Dependency Chains</CardTitle>
                      </CardHeader>
                      <CardContent className="pb-4 space-y-3">
                        {taskChains.length === 0 ? (
                          <p className="text-sm text-muted-foreground font-sans">No task dependencies defined.</p>
                        ) : (
                          taskChains.map((chain) => (
                            <div key={chain.task.id} className="border border-border/30 rounded-lg p-3">
                              <div className="flex items-center gap-2 mb-2">
                                <FiLink className="w-3.5 h-3.5 text-primary" />
                                <span className={cn('text-sm font-medium font-serif', chain.task.completed && 'line-through text-muted-foreground')}>{chain.task.name}</span>
                                {chain.task.completed ? (
                                  <Badge variant="secondary" className="text-[10px]">Completed</Badge>
                                ) : (
                                  <Badge className={cn('text-[10px] border-0', getPriorityClasses(chain.task.priority))}>{chain.task.priority}</Badge>
                                )}
                              </div>
                              <div className="ml-5 space-y-1">
                                <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-sans">Depends on:</p>
                                {chain.dependencies.map((dep) => (
                                  <div key={dep.id} className="flex items-center gap-2 text-xs font-sans">
                                    {dep.completed ? (
                                      <FiCheckCircle className="w-3 h-3 text-primary shrink-0" />
                                    ) : (
                                      <FiClock className="w-3 h-3 text-muted-foreground shrink-0" />
                                    )}
                                    <span className={cn(dep.completed && 'line-through text-muted-foreground')}>{dep.name}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))
                        )}
                      </CardContent>
                    </Card>
                  </div>
                )}
              </div>

              {/* === AI ASSISTANT PANEL === */}
              {showAssistant && (
                <aside className="w-[380px] h-[calc(100vh-57px)] sticky top-[57px] border-l border-border/30 bg-card flex flex-col shrink-0">
                  <div className="px-4 py-3 border-b border-border/20 flex items-center justify-between">
                    <h3 className="font-semibold font-serif text-base">Task Assistant</h3>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShowAssistant(false)}>
                      <FiX className="w-4 h-4" />
                    </Button>
                  </div>

                  <ScrollArea className="flex-1 p-4">
                    <div className="space-y-4">
                      {chatMessages.length === 0 && (
                        <div className="text-center py-8">
                          <FiMessageSquare className="w-8 h-8 mx-auto text-muted-foreground/40 mb-3" />
                          <p className="text-sm text-muted-foreground font-sans">Ask about your tasks, get priority suggestions, or request a weekly summary.</p>
                        </div>
                      )}
                      {chatMessages.map((msg, i) => (
                        <div key={i} className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                          <div className={cn('max-w-[90%] rounded-xl px-3.5 py-2.5', msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-muted/70 text-foreground')}>
                            <div className="text-sm font-sans">{renderMarkdown(msg.content)}</div>
                            {Array.isArray(msg.recommendations) && msg.recommendations.length > 0 && (
                              <div className="mt-3 space-y-1.5">
                                <p className="text-[10px] uppercase tracking-widest font-sans font-medium opacity-70">Recommendations</p>
                                {msg.recommendations.map((rec, j) => (
                                  <RecommendationCard key={j} rec={rec} />
                                ))}
                              </div>
                            )}
                            {Array.isArray(msg.overdue_tasks) && msg.overdue_tasks.length > 0 && (
                              <div className="mt-3 space-y-1.5">
                                <p className="text-[10px] uppercase tracking-widest font-sans font-medium opacity-70">Overdue Tasks</p>
                                {msg.overdue_tasks.map((item, j) => (
                                  <OverdueTaskCard key={j} item={item} />
                                ))}
                              </div>
                            )}
                            <p className="text-[10px] opacity-50 font-sans mt-1.5">
                              {msg.timestamp instanceof Date ? format(msg.timestamp, 'HH:mm') : ''}
                            </p>
                          </div>
                        </div>
                      ))}
                      {chatLoading && (
                        <div className="flex justify-start">
                          <div className="bg-muted/70 rounded-xl px-4 py-3 flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-primary animate-bounce" />
                            <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0.15s' }} />
                            <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0.3s' }} />
                          </div>
                        </div>
                      )}
                      <div ref={chatEndRef} />
                    </div>
                  </ScrollArea>

                  <div className="px-4 py-3 border-t border-border/20">
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {["Today's Focus", 'Overdue Summary', 'Reorganize Week', 'Priority Breakdown'].map((prompt) => (
                        <button key={prompt} onClick={() => setChatInput(prompt)} className="text-[11px] font-sans px-2.5 py-1 rounded-full bg-muted hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors border border-border/30">
                          {prompt}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input className="flex-1 h-9 text-sm font-sans bg-muted/30 border-border/30" placeholder="Ask about your tasks..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendChat() } }} disabled={chatLoading} />
                      <Button size="icon" className="h-9 w-9 bg-primary text-primary-foreground shrink-0" onClick={handleSendChat} disabled={chatLoading || !chatInput.trim()}>
                        <FiSend className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </aside>
              )}
            </div>
          </main>

          {/* === ADD/EDIT TASK DIALOG === */}
          <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
            <DialogContent className="max-w-lg bg-card border-border/30 max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-serif text-lg">{editingTask ? 'Edit Task' : 'New Task'}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div>
                  <Label className="text-xs font-sans font-medium">Task Name *</Label>
                  <Input className="mt-1 font-sans text-sm border-border/30" placeholder="What needs to be done?" value={formData.name} onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs font-sans font-medium">Description</Label>
                  <Textarea className="mt-1 font-sans text-sm border-border/30 resize-none" rows={3} placeholder="Optional details..." value={formData.description} onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs font-sans font-medium">Category</Label>
                    {!showFormNewCategory ? (
                      <Select value={formData.category} onValueChange={(val) => {
                        if (val === '__new__') {
                          setShowFormNewCategory(true)
                        } else {
                          setFormData((prev) => ({ ...prev, category: val }))
                        }
                      }}>
                        <SelectTrigger className="mt-1 font-sans text-sm border-border/30">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {categories.filter((c) => c !== 'All').map((cat) => (
                            <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                          ))}
                          <SelectItem value="__new__">+ Create New</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <div className="flex gap-1 mt-1">
                        <Input className="font-sans text-sm border-border/30" placeholder="New category" value={formNewCategory} onChange={(e) => setFormNewCategory(e.target.value)} />
                        <Button variant="ghost" size="icon" className="shrink-0 h-9 w-9" onClick={() => { setShowFormNewCategory(false); setFormNewCategory('') }}>
                          <FiX className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                  <div>
                    <Label className="text-xs font-sans font-medium">Recurrence</Label>
                    <Select value={formData.recurrence} onValueChange={(val) => setFormData((prev) => ({ ...prev, recurrence: val as Task['recurrence'] }))}>
                      <SelectTrigger className="mt-1 font-sans text-sm border-border/30">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="None">None</SelectItem>
                        <SelectItem value="Daily">Daily</SelectItem>
                        <SelectItem value="Weekly">Weekly</SelectItem>
                        <SelectItem value="Monthly">Monthly</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-xs font-sans font-medium">Due Date *</Label>
                    <Input className="mt-1 font-sans text-sm border-border/30" type="date" value={formData.dueDate} onChange={(e) => setFormData((prev) => ({ ...prev, dueDate: e.target.value }))} />
                  </div>
                  <div>
                    <Label className="text-xs font-sans font-medium">Due Time</Label>
                    <Input className="mt-1 font-sans text-sm border-border/30" type="time" value={formData.dueTime} onChange={(e) => setFormData((prev) => ({ ...prev, dueTime: e.target.value }))} />
                  </div>
                </div>
                <div>
                  <Label className="text-xs font-sans font-medium">Priority</Label>
                  <div className="flex gap-2 mt-1">
                    {(['Low', 'Medium', 'High', 'Urgent'] as Task['priority'][]).map((p) => (
                      <button key={p} onClick={() => setFormData((prev) => ({ ...prev, priority: p }))} className={cn('flex-1 py-2 rounded-lg text-xs font-sans font-medium transition-all border', formData.priority === p ? cn(getPriorityClasses(p), 'border-transparent shadow-sm') : 'bg-muted/30 text-muted-foreground border-border/30 hover:bg-muted')}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                {incompleteTasks.filter((t) => t.id !== editingTask?.id).length > 0 && (
                  <div>
                    <Label className="text-xs font-sans font-medium">Depends On</Label>
                    <div className="mt-1 border border-border/30 rounded-lg p-2 max-h-32 overflow-y-auto space-y-1">
                      {incompleteTasks.filter((t) => t.id !== editingTask?.id).map((t) => (
                        <label key={t.id} className="flex items-center gap-2 text-xs font-sans cursor-pointer hover:bg-muted/30 p-1 rounded">
                          <Checkbox
                            checked={formData.dependsOn.includes(t.id)}
                            onCheckedChange={(checked) => {
                              setFormData((prev) => ({
                                ...prev,
                                dependsOn: checked
                                  ? [...prev.dependsOn, t.id]
                                  : prev.dependsOn.filter((dId) => dId !== t.id),
                              }))
                            }}
                            className="border-border"
                          />
                          <span className="flex-1">{t.name}</span>
                          <Badge className={cn('text-[9px] px-1.5 py-0 border-0', getPriorityClasses(t.priority))}>{t.priority}</Badge>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setShowAddModal(false)} className="font-sans text-sm border-border/30">Cancel</Button>
                <Button onClick={handleSaveTask} className="bg-primary text-primary-foreground font-sans text-sm">{editingTask ? 'Save Changes' : 'Create Task'}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </TooltipProvider>
    </ErrorBoundary>
  )
}
