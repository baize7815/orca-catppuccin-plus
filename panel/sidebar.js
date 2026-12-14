const api = globalThis.orca

const EXPANDED_STORAGE_KEY = 'expandedProjects.v1'
const COLLAPSED_STORAGE_KEY = 'collapsedSections.v1'

const $newBtn = document.getElementById('btn-new-chat')
const $toggleLeftBtn = document.getElementById('btn-toggle-left')
const $refreshBtn = document.getElementById('btn-refresh')
const $quickInput = document.getElementById('quick-input')
const $quickPromptBtn = document.getElementById('btn-quick-prompt')
const $listRoot = document.getElementById('list-root')
const $ctxMenu = document.getElementById('ctx-menu')
const $toast = document.getElementById('toast')
const $toastMsg = document.getElementById('toast-msg')
const $toastUndo = document.getElementById('toast-undo')

let state = null
let expandedIds = new Set()
let collapsedSections = new Set()
let expandedInitialized = false
let filterText = ''
let editingWorkspaceId = null
let busyCreate = false
let toastTimer = null
let toastUndoFn = null
let confirmDelete = null
let confirmProjectRemoval = null
let archiveDrawerOpen = false
let lastHasMatches = true
let firstMatchedOpenTarget = null
let activeMenuRow = null

function syncThemeClass(colorScheme) {
  if (colorScheme === 'light') {
    document.documentElement.classList.add('light')
  } else if (colorScheme === 'dark') {
    document.documentElement.classList.remove('light')
  }
}

function showToast(msg, { isError = false, undoLabel = '撤销', onUndo = null, durationMs = 4500 } = {}) {
  if (toastTimer) {
    clearTimeout(toastTimer)
    toastTimer = null
  }
  toastUndoFn = typeof onUndo === 'function' ? onUndo : null
  if (!msg) {
    $toast.hidden = true
    $toastMsg.textContent = ''
    $toast.classList.remove('is-error')
    $toastUndo.hidden = true
    return
  }
  $toast.hidden = false
  $toastMsg.textContent = msg
  $toast.classList.toggle('is-error', Boolean(isError))
  if (toastUndoFn) {
    $toastUndo.textContent = undoLabel
    $toastUndo.hidden = false
  } else {
    $toastUndo.hidden = true
  }
  if (durationMs > 0) {
    toastTimer = setTimeout(() => showToast(''), durationMs)
  }
}

$toastUndo.addEventListener('click', async () => {
  const fn = toastUndoFn
  showToast('')
  if (fn) await fn()
})

async function loadExpanded() {
  try {
    const [savedExpanded, savedCollapsed] = await Promise.all([
      api.storage.get(EXPANDED_STORAGE_KEY),
      api.storage.get(COLLAPSED_STORAGE_KEY),
    ])
    if (Array.isArray(savedExpanded)) {
      expandedIds = new Set(savedExpanded.filter((x) => typeof x === 'string'))
      expandedInitialized = true
    }
    if (Array.isArray(savedCollapsed)) {
      collapsedSections = new Set(savedCollapsed.filter((x) => typeof x === 'string'))
    }
  } catch {
    // ignore storage read error
  }
}

async function saveExpanded() {
  try {
    await api.storage.set(EXPANDED_STORAGE_KEY, [...expandedIds])
  } catch {
    // ignore
  }
}

async function saveCollapsed() {
  try {
    await api.storage.set(COLLAPSED_STORAGE_KEY, [...collapsedSections])
  } catch {
    // ignore
  }
}

function svgChevron() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'chevron')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('fill', 'none')
  svg.innerHTML = '<path d="M6 4l4 4-4 4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'
  return svg
}

function svgFolder() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'folder-ico')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('fill', 'none')
  svg.innerHTML =
    '<path d="M2.25 4.25c0-.69.56-1.25 1.25-1.25h2.7l1.2 1.4h5.1c.69 0 1.25.56 1.25 1.25v6.1c0 .69-.56 1.25-1.25 1.25h-9c-.69 0-1.25-.56-1.25-1.25v-7.5z" stroke="currentColor" stroke-width="1.2"/>'
  return svg
}

function svgPlus() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('fill', 'none')
  svg.innerHTML = '<path d="M8 3.5v9M3.5 8h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'
  return svg
}

function svgEdit() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('fill', 'none')
  svg.innerHTML =
    '<path d="M11.3 2.7a1.3 1.3 0 0 1 1.85 1.85L5.7 12l-2.7.7.7-2.7 7.6-7.3z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round"/>'
  return svg
}

function makeSvg(inner, cls) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  if (cls) svg.setAttribute('class', cls)
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('fill', 'none')
  svg.innerHTML = inner
  return svg
}

function svgBot() {
  return makeSvg(
    '<path d="M8 2.2v1.6M4.5 5.2h7a1.5 1.5 0 0 1 1.5 1.5v4.6a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 11.3V6.7a1.5 1.5 0 0 1 1.5-1.5z" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/><circle cx="6.1" cy="8.7" r="0.85" fill="currentColor"/><circle cx="9.9" cy="8.7" r="0.85" fill="currentColor"/>',
    'bot-ico'
  )
}

function svgMore() {
  return makeSvg('<circle cx="3.5" cy="8" r="1.15" fill="currentColor"/><circle cx="8" cy="8" r="1.15" fill="currentColor"/><circle cx="12.5" cy="8" r="1.15" fill="currentColor"/>')
}

function svgPin() {
  return makeSvg('<path d="M9.8 2.4l3.8 3.8-1.2 1.2-1-.3-2.3 2.3.4 2.1-1.1 1.1-2.2-2.2-2.9 2.9-.7-.7 2.9-2.9-2.2-2.2 1.1-1.1 2.1.4 2.3-2.3-.3-1 1.3-1.1z" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round"/>')
}

function svgArchive() {
  return makeSvg('<rect x="2.25" y="2.75" width="11.5" height="2.6" rx="0.8" stroke="currentColor" stroke-width="1.2"/><path d="M3.25 5.35v6.4c0 .7.55 1.25 1.25 1.25h7c.7 0 1.25-.55 1.25-1.25v-6.4M6.3 8.5h3.4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>')
}

function svgTrash() {
  return makeSvg('<path d="M3.2 4.5h9.6M6.1 4.5V3.1c0-.4.3-.7.7-.7h2.4c.4 0 .7.3.7.7v1.4M4.6 4.5l.6 8.1c0 .5.45.9.95.9h3.7c.5 0 .95-.4.95-.9l.6-8.1" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>')
}

function svgEyeOff() {
  return makeSvg('<path d="M2.2 8s2.1-3.6 5.8-3.6S13.8 8 13.8 8s-2.1 3.6-5.8 3.6S2.2 8 2.2 8z" stroke="currentColor" stroke-width="1.15"/><path d="M2.6 13.4L13.4 2.6" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>')
}

function svgUndo() {
  return makeSvg('<path d="M4.2 6.2H10a3.2 3.2 0 1 1 0 6.4H7.2M6.2 3.8L3.8 6.2l2.4 2.4" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>')
}

function closeContextMenu() {
  if (activeMenuRow) {
    activeMenuRow.classList.remove('menu-open')
    activeMenuRow = null
  }
  $ctxMenu.hidden = true
  $ctxMenu.replaceChildren()
}

function openContextMenu(anchorOrPoint, items, rowEl) {
  closeContextMenu()
  if (rowEl) {
    activeMenuRow = rowEl
    rowEl.classList.add('menu-open')
  }

  for (const item of items) {
    if (item.type === 'sep') {
      const sep = document.createElement('div')
      sep.className = 'ctx-sep'
      $ctxMenu.appendChild(sep)
      continue
    }
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'ctx-item' + (item.danger ? ' danger' : '') + (item.disabled ? ' disabled' : '')
    if (item.title) btn.title = item.title
    if (item.iconSvg) {
      const icoWrap = document.createElement('span')
      icoWrap.className = 'ctx-item-ico'
      icoWrap.appendChild(item.iconSvg)
      btn.appendChild(icoWrap)
    }
    const text = document.createElement('span')
    text.textContent = item.label
    btn.appendChild(text)
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      if (item.disabled) return
      closeContextMenu()
      void item.onClick?.()
    })
    $ctxMenu.appendChild(btn)
  }

  $ctxMenu.style.left = '0px'
  $ctxMenu.style.top = '0px'
  $ctxMenu.hidden = false

  const menuRect = $ctxMenu.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  let x = 8
  let y = 8
  if (anchorOrPoint instanceof HTMLElement) {
    const r = anchorOrPoint.getBoundingClientRect()
    x = r.right - menuRect.width
    y = r.bottom + 4
    if (y + menuRect.height > vh - 8) y = r.top - menuRect.height - 4
  } else if (anchorOrPoint) {
    x = anchorOrPoint.x
    y = anchorOrPoint.y
    if (y + menuRect.height > vh - 8) y = y - menuRect.height
  }
  x = Math.max(6, Math.min(x, vw - menuRect.width - 6))
  y = Math.max(6, Math.min(y, vh - menuRect.height - 6))
  $ctxMenu.style.left = `${x}px`
  $ctxMenu.style.top = `${y}px`
}

document.addEventListener('pointerdown', (e) => {
  if (!$ctxMenu.hidden && !$ctxMenu.contains(e.target)) closeContextMenu()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$ctxMenu.hidden) {
    e.stopPropagation()
    closeContextMenu()
  }
})
window.addEventListener('blur', closeContextMenu)
$listRoot.addEventListener('scroll', closeContextMenu)

function createCollapsibleSection(sectionKey, titleText, countNum, forceExpand) {
  const isExpanded = forceExpand || !collapsedSections.has(sectionKey)
  const section = document.createElement('section')
  section.className = 'section' + (isExpanded ? ' expanded' : '')

  const header = document.createElement('div')
  header.className = 'section-title'
  header.title = isExpanded ? `点击折叠「${titleText}」` : `点击展开「${titleText}」`
  header.appendChild(svgChevron())

  const title = document.createElement('span')
  title.textContent = titleText
  header.appendChild(title)

  if (typeof countNum === 'number' && countNum > 0) {
    const count = document.createElement('span')
    count.className = 'section-count'
    count.textContent = String(countNum)
    header.appendChild(count)
  }

  header.addEventListener('click', () => {
    if (collapsedSections.has(sectionKey)) collapsedSections.delete(sectionKey)
    else collapsedSections.add(sectionKey)
    void saveCollapsed()
    render()
  })

  section.appendChild(header)
  return { section, isExpanded }
}

function createDot(status, isPendingRename) {
  const dot = document.createElement('span')
  dot.className = 'dot'
  if (status === 'working') {
    dot.classList.add('working')
    dot.title = '智能体运行中'
  } else if (status === 'permission') {
    dot.classList.add('permission')
    dot.title = '等待输入/确认'
  } else if (isPendingRename) {
    dot.classList.add('pending')
    dot.title = '等待首个问题自动命名'
  } else {
    dot.classList.add('idle')
  }
  return dot
}

function startInlineRename(wsId, currentName, labelEl) {
  editingWorkspaceId = wsId
  const input = document.createElement('input')
  input.type = 'text'
  input.className = 'inline-rename'
  input.value = currentName
  labelEl.replaceWith(input)
  input.focus()
  input.select()

  let finished = false
  const commit = async (save) => {
    if (finished) return
    finished = true
    editingWorkspaceId = null
    const next = input.value.trim()
    if (save && next && next !== currentName) {
      try {
        await api.plugin.request('sidebar.renameWorkspace', { workspaceId: wsId, name: next })
        await fetchState()
        return
      } catch (err) {
        showToast(`重命名失败：${err?.message || err}`, { isError: true })
      }
    }
    render()
  }

  input.addEventListener('click', (e) => e.stopPropagation())
  input.addEventListener('keydown', (e) => {
    e.stopPropagation()
    if (e.key === 'Enter') {
      e.preventDefault()
      void commit(true)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      void commit(false)
    }
  })
  input.addEventListener('blur', () => {
    void commit(true)
  })
}

async function handleQuickCreate({ projectId, prompt } = {}) {
  if (busyCreate) return
  busyCreate = true
  $newBtn.disabled = true
  const agentName = state?.settings?.defaultAgent === 'none' ? '' : `并启动 ${state?.settings?.defaultAgent || 'Pi'}`
  showToast(`正在免弹窗创建工作区${agentName}…`, { durationMs: 0 })

  try {
    const res = await api.plugin.request('sidebar.quickCreate', {
      ...(projectId ? { projectId } : {}),
      ...(prompt ? { prompt } : {}),
    })
    if (projectId) {
      expandedIds.add(projectId)
      void saveExpanded()
    }
    if (prompt) {
      $quickInput.value = ''
      filterText = ''
      $quickPromptBtn.hidden = true
    }
    showToast(`已进入「${res?.name || '新对话'}」`, { durationMs: 2400 })
    await fetchState()
  } catch (err) {
    showToast(`创建失败：${err?.message || err}`, { isError: true, durationMs: 5000 })
  } finally {
    busyCreate = false
    $newBtn.disabled = false
  }
}

async function handleOpenRow(item) {
  try {
    // The plugin bridge accepts JSON values only; workspace-only recent rows
    // have no session fields, so do not pass undefined properties across it.
    const input = Object.fromEntries(Object.entries(item).filter(([, value]) => value !== undefined))
    await api.plugin.request('sidebar.openWorkspace', input)
  } catch (err) {
    showToast(`切换失败：${err?.message || err}`, { isError: true })
  }
}

async function handleArchiveWorkspace({ workspaceId, name }) {
  try {
    const res = await api.plugin.request('sidebar.archiveWorkspace', { workspaceId })
    if (res?.state) {
      state = res.state
      render()
    }
    showToast(`已归档「${name}」`, {
      undoLabel: '撤销',
      onUndo: () => handleUnarchiveWorkspace({ workspaceId, name, activate: Boolean(res?.wasActive) }),
    })
  } catch (err) {
    showToast(`归档失败：${err?.message || err}`, { isError: true })
  }
}

async function handleUnarchiveWorkspace({ workspaceId, name, activate = false }) {
  try {
    const res = await api.plugin.request('sidebar.unarchiveWorkspace', { workspaceId, activate })
    if (res?.state) {
      state = res.state
      render()
    }
    showToast(`已恢复「${name}」`, { durationMs: 2600 })
  } catch (err) {
    showToast(`恢复失败：${err?.message || err}`, { isError: true })
  }
}

async function handleTogglePin({ workspaceId, name, isPinned }) {
  try {
    const res = await api.plugin.request('sidebar.togglePinWorkspace', { workspaceId, pinned: !isPinned })
    if (res?.state) {
      state = res.state
      render()
    }
    showToast(res?.pinned ? `已置顶「${name}」` : `已取消置顶「${name}」`, { durationMs: 2200 })
  } catch (err) {
    showToast(`置顶操作失败：${err?.message || err}`, { isError: true })
  }
}

async function handleHideProject({ projectId, hostId, name, hidden }) {
  try {
    const res = await api.plugin.request('sidebar.setProjectHidden', { projectId, hostId, hidden })
    if (res?.state) {
      state = res.state
      render()
    }
    if (hidden) {
      showToast(`已隐藏项目「${name}」`, {
        undoLabel: '撤销',
        onUndo: () => handleHideProject({ projectId, hostId, name, hidden: false }),
      })
    } else {
      showToast(`已恢复显示项目「${name}」`, { durationMs: 2400 })
    }
  } catch (err) {
    showToast(`项目操作失败：${err?.message || err}`, { isError: true })
  }
}

function openDeleteConfirm({ rowKey, workspaceId, name, kind, branch }) {
  confirmDelete = {
    rowKey,
    workspaceId,
    name,
    kind: kind || 'worktree',
    branch: branch || '',
    force: false,
    deleteBranch: false,
    error: '',
    detail: '',
    busy: false,
  }
  render()
}

async function submitDeleteConfirm() {
  if (!confirmDelete || confirmDelete.busy) return
  confirmDelete.busy = true
  render()
  try {
    const res = await api.plugin.request('sidebar.deleteWorkspace', {
      workspaceId: confirmDelete.workspaceId,
      force: confirmDelete.force,
      deleteBranch: confirmDelete.deleteBranch,
    })
    if (res?.ok) {
      const deletedName = confirmDelete.name
      confirmDelete = null
      if (res.state) state = res.state
      render()
      showToast(`已删除「${deletedName}」`, { durationMs: 2600 })
    } else if (res?.needsForce) {
      confirmDelete.busy = false
      confirmDelete.force = true
      confirmDelete.error = res.error || '存在未提交修改或运行中终端，是否强制删除？'
      confirmDelete.detail = res.detail || ''
      render()
    } else {
      const errText = res?.error || '删除失败'
      confirmDelete = null
      render()
      showToast(errText, { isError: true, durationMs: 5500 })
    }
  } catch (err) {
    const errText = err?.message || String(err)
    confirmDelete = null
    render()
    showToast(`删除失败：${errText}`, { isError: true, durationMs: 5500 })
  }
}

function renderDeleteConfirmBar(cfg, inRoot = false) {
  const bar = document.createElement('div')
  bar.className = 'confirm-bar' + (inRoot ? ' in-root' : '')

  const msg = document.createElement('div')
  msg.className = 'confirm-msg'
  msg.textContent = cfg.error || (cfg.kind === 'folder'
    ? `移除工作区「${cfg.name}」？其会话将停止，文件夹保留在磁盘上。`
    : `永久删除工作区「${cfg.name}」？这会移除整个工作区目录和其中的文件，并影响该工作区内所有会话。`)
  bar.appendChild(msg)

  if (cfg.detail) {
    const detail = document.createElement('div')
    detail.className = 'confirm-detail'
    detail.textContent = cfg.detail
    bar.appendChild(detail)
  }

  const branchLower = (cfg.branch || '').trim().toLowerCase()
  if (cfg.kind === 'worktree' && branchLower && !['main', 'master', 'head'].includes(branchLower)) {
    const chkLabel = document.createElement('label')
    chkLabel.className = 'confirm-check'
    const chk = document.createElement('input')
    chk.type = 'checkbox'
    chk.checked = Boolean(cfg.deleteBranch)
    chk.disabled = cfg.busy
    chk.addEventListener('change', () => {
      if (confirmDelete) confirmDelete.deleteBranch = chk.checked
    })
    chkLabel.appendChild(chk)
    const span = document.createElement('span')
    span.textContent = `同时删除分支 ${cfg.branch}`
    chkLabel.appendChild(span)
    bar.appendChild(chkLabel)
  }

  const actions = document.createElement('div')
  actions.className = 'confirm-actions'

  const cancelBtn = document.createElement('button')
  cancelBtn.type = 'button'
  cancelBtn.className = 'confirm-btn'
  cancelBtn.textContent = '取消'
  cancelBtn.disabled = cfg.busy
  cancelBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    confirmDelete = null
    render()
  })

  const okBtn = document.createElement('button')
  okBtn.type = 'button'
  okBtn.className = 'confirm-btn danger'
  okBtn.textContent = cfg.busy ? '删除中…' : cfg.force ? '强制删除' : '删除'
  okBtn.disabled = cfg.busy
  okBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    void submitDeleteConfirm()
  })

  actions.appendChild(cancelBtn)
  actions.appendChild(okBtn)
  bar.appendChild(actions)
  return bar
}

function renderProjectRemovalConfirm(project) {
  const bar = document.createElement('div')
  bar.className = 'confirm-bar in-root'
  const msg = document.createElement('div')
  msg.className = 'confirm-msg'
  msg.textContent = `从 Orca 移除项目「${project.name}」及本机配置？此操作不删除磁盘文件。若项目有活动终端或保存的工作区，Orca 可能拒绝。`
  bar.appendChild(msg)
  const actions = document.createElement('div')
  actions.className = 'confirm-actions'
  const cancel = document.createElement('button')
  cancel.className = 'confirm-btn'
  cancel.textContent = '取消'
  cancel.onclick = () => { confirmProjectRemoval = null; render() }
  const remove = document.createElement('button')
  remove.className = 'confirm-btn danger'
  remove.textContent = '移除项目'
  remove.onclick = async () => {
    remove.disabled = true
    cancel.disabled = true
    try {
      const res = await api.plugin.request('sidebar.removeProject', { projectId: project.id })
      confirmProjectRemoval = null
      if (res?.state) state = res.state
      render()
      showToast(`已从 Orca 移除「${project.name}」`)
    } catch (err) {
      confirmProjectRemoval = null
      render()
      showToast(`移除项目失败：${err?.message || err}`, { isError: true, durationMs: 7000 })
    }
  }
  actions.append(cancel, remove)
  bar.appendChild(actions)
  return bar
}

function buildSessionMenuItems({ rowKey, workspaceId, name, isPinned, canDelete, kind, branch, onRename }) {
  return [
    {
      label: isPinned ? '取消置顶工作区' : '置顶工作区',
      iconSvg: svgPin(),
      onClick: () => handleTogglePin({ workspaceId, name, isPinned }),
    },
    {
      label: '重命名工作区',
      iconSvg: svgEdit(),
      onClick: onRename,
    },
    {
      label: '归档工作区（仅此侧栏）',
      title: '隐藏该工作区及其所有会话，可从侧栏底部恢复；原生侧栏不受影响',
      iconSvg: svgArchive(),
      onClick: () => handleArchiveWorkspace({ workspaceId, name }),
    },
    { type: 'sep' },
    canDelete
      ? {
          label: '删除整个工作区…',
          iconSvg: svgTrash(),
          danger: true,
          onClick: () => openDeleteConfirm({ rowKey, workspaceId, name, kind, branch }),
        }
      : {
          label: '项目根工作区不可删除',
          iconSvg: svgTrash(),
          disabled: true,
          title: '主分支或文件夹根目录不可物理删除，可使用「归档会话」或「隐藏项目」',
        },
  ]
}

function toggleProjectExpanded(projectId) {
  if (expandedIds.has(projectId)) expandedIds.delete(projectId)
  else expandedIds.add(projectId)
  void saveExpanded()
  render()
}

function renderWorkspaceRow(ws, pendingSet) {
  const frag = document.createDocumentFragment()
  const rowKey = `ws:${ws.id}`
  const row = document.createElement('div')
  row.className = 'ws-row' + (ws.isActive ? ' active' : '')
  row.title = ws.path ? `${ws.name}\n${ws.path}` : ws.name

  const isPending = pendingSet.has(ws.id)
  row.appendChild(createDot(ws.state, isPending))

  if (ws.isPinned) {
    const pin = document.createElement('span')
    pin.className = 'pin-badge'
    pin.title = '已置顶'
    pin.appendChild(svgPin())
    row.appendChild(pin)
  }

  const label = document.createElement('span')
  label.className = 'label'
  label.textContent = ws.name
  row.appendChild(label)

  const getMenuItems = () =>
    buildSessionMenuItems({
      rowKey,
      workspaceId: ws.id,
      name: ws.name,
      isPinned: ws.isPinned,
      canDelete: ws.canDelete,
      kind: ws.kind,
      branch: ws.branch,
      onRename: () => startInlineRename(ws.id, ws.name, label),
    })

  const moreBtn = document.createElement('button')
  moreBtn.type = 'button'
  moreBtn.className = 'row-action row-more-btn'
  moreBtn.title = '工作区操作（置顶、重命名、归档、删除）'
  moreBtn.setAttribute('aria-label', `${ws.name} 更多操作`)
  moreBtn.appendChild(svgMore())
  moreBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    openContextMenu(moreBtn, getMenuItems(), row)
  })
  row.appendChild(moreBtn)

  row.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    e.stopPropagation()
    openContextMenu({ x: e.clientX, y: e.clientY }, getMenuItems(), row)
  })

  row.addEventListener('click', () => {
    if (editingWorkspaceId) return
    void handleOpenRow({ workspaceId: ws.id })
  })

  frag.appendChild(row)
  if (confirmDelete && confirmDelete.rowKey === rowKey) {
    frag.appendChild(renderDeleteConfirmBar(confirmDelete, false))
  }
  return frag
}

function updateQuickPromptUi() {
  const hasText = Boolean(filterText.trim())
  $quickPromptBtn.hidden = !hasText
  if (hasText) {
    $quickPromptBtn.textContent = '新建对话'
  }
}

function render() {
  if (!state) return
  if (editingWorkspaceId) return
  closeContextMenu()

  const q = filterText.trim().toLowerCase()
  const pendingSet = new Set(state.pendingIds || [])

  if (confirmDelete) {
    const stillPresent =
      (state.projects || []).some((p) => p.workspaces.some((w) => w.id === confirmDelete.workspaceId)) ||
      (state.recent || []).some((r) => r.workspaceId === confirmDelete.workspaceId) ||
      (state.archivedWorkspaces || []).some((a) => a.id === confirmDelete.workspaceId)
    if (!stillPresent) confirmDelete = null
  }

  if (!expandedInitialized && Array.isArray(state.projects)) {
    const activeProj = state.projects.find((p) => p.hasActive)
    if (activeProj) expandedIds.add(activeProj.id)
    expandedInitialized = true
  }

  firstMatchedOpenTarget = null
  const frag = document.createDocumentFragment()

  // Section 0: Bots (可折叠)
  const filteredBots = (state.bots || []).filter((bot) => {
    if (!q) return true
    return (
      (bot.name || '').toLowerCase().includes(q) ||
      (bot.specialty || '').toLowerCase().includes(q)
    )
  })

  if (filteredBots.length > 0) {
    const { section: botSection, isExpanded: botsExpanded } = createCollapsibleSection(
      'bots',
      'Bots',
      filteredBots.length,
      Boolean(q)
    )
    for (const bot of filteredBots) {
      if (!firstMatchedOpenTarget && bot.workspaceId) {
        firstMatchedOpenTarget = { workspaceId: bot.workspaceId }
      }
      if (!botsExpanded) continue
      const row = document.createElement('div')
      row.className = 'bot-row' + (bot.isActive ? ' active' : '')
      row.title = bot.specialty ? `${bot.name}\n${bot.specialty}` : bot.name
      row.appendChild(svgBot())

      const nameSpan = document.createElement('span')
      nameSpan.className = 'label'
      nameSpan.textContent = bot.name
      row.appendChild(nameSpan)

      if (bot.specialty) {
        const sub = document.createElement('span')
        sub.className = 'bot-sub'
        sub.textContent = bot.specialty
        row.appendChild(sub)
      }

      if (bot.state && bot.state !== 'inactive') {
        row.appendChild(createDot(bot.state, false))
      }

      row.addEventListener('click', () => {
        if (bot.workspaceId) {
          void handleOpenRow({ workspaceId: bot.workspaceId })
        } else {
          showToast(`Bot「${bot.name}」暂无可直接切换的工作区，请在左侧 Bots 栏打开`, { durationMs: 3000 })
        }
      })

      botSection.appendChild(row)
    }
    frag.appendChild(botSection)
  }

  // Section 1: 项目 (可折叠)
  const filteredProjects = (state.projects || [])
    .map((proj) => {
      const projMatches = !q || proj.name.toLowerCase().includes(q)
      const matchingWorkspaces = proj.workspaces.filter(
        (w) => !q || projMatches || w.name.toLowerCase().includes(q) || (w.branch || '').toLowerCase().includes(q)
      )
      if (q && !projMatches && matchingWorkspaces.length === 0) return null
      return { ...proj, visibleWorkspaces: q ? matchingWorkspaces : proj.workspaces }
    })
    .filter(Boolean)

  const { section: projSection, isExpanded: projSectionExpanded } = createCollapsibleSection(
    'projects',
    '项目',
    filteredProjects.length,
    Boolean(q)
  )

  for (const proj of filteredProjects) {
    if (!firstMatchedOpenTarget && proj.visibleWorkspaces.length > 0) {
      firstMatchedOpenTarget = { workspaceId: proj.visibleWorkspaces[0].id }
    }
  }

  if (projSectionExpanded) {
    if (filteredProjects.length === 0) {
      const empty = document.createElement('div')
      empty.className = 'empty-hint'
      empty.textContent = q ? '没有匹配的项目' : '暂无项目'
      projSection.appendChild(empty)
    } else {
      for (const proj of filteredProjects) {
        const isExpanded = Boolean(q) || expandedIds.has(proj.id)
        const projRow = document.createElement('div')
        projRow.className =
          'proj-row' + (isExpanded ? ' expanded' : '') + (proj.hasActive ? ' has-active' : '')
        projRow.title = proj.primaryWorkspaceId
          ? `${proj.name} · 点击一键切换工作区`
          : proj.path
            ? `${proj.name} (${proj.kind})\n${proj.path}`
            : proj.name

        const chevronBtn = document.createElement('button')
        chevronBtn.type = 'button'
        chevronBtn.className = 'proj-chevron-btn'
        chevronBtn.title = isExpanded ? '折叠' : '展开'
        chevronBtn.setAttribute('aria-label', isExpanded ? `折叠 ${proj.name}` : `展开 ${proj.name}`)
        chevronBtn.appendChild(svgChevron())
        chevronBtn.addEventListener('click', (e) => {
          e.stopPropagation()
          toggleProjectExpanded(proj.id)
        })
        projRow.appendChild(chevronBtn)
        projRow.appendChild(svgFolder())

        const nameSpan = document.createElement('span')
        nameSpan.className = 'label'
        nameSpan.textContent = proj.name
        projRow.appendChild(nameSpan)

        if (proj.visibleWorkspaces.length > 0) {
          const count = document.createElement('span')
          count.className = 'proj-count'
          count.textContent = String(proj.visibleWorkspaces.length)
          projRow.appendChild(count)
        }

        if (proj.id !== '__other__') {
          const addBtn = document.createElement('button')
          addBtn.type = 'button'
          addBtn.className = 'row-action'
          addBtn.title = `在「${proj.name}」免弹窗新建工作区并启动智能体`
          addBtn.setAttribute('aria-label', `在 ${proj.name} 新建工作区`)
          addBtn.appendChild(svgPlus())
          addBtn.addEventListener('click', (e) => {
            e.stopPropagation()
            void handleQuickCreate({ projectId: proj.id })
          })
          projRow.appendChild(addBtn)

          const getProjMenu = () => [
            {
              label: '在此新建对话',
              iconSvg: svgPlus(),
              onClick: () => handleQuickCreate({ projectId: proj.id }),
            },
            {
              label: isExpanded ? '折叠子会话' : '展开子会话',
              iconSvg: svgChevron(),
              onClick: () => toggleProjectExpanded(proj.id),
            },
            { type: 'sep' },
            {
              label: '隐藏此项目',
              iconSvg: svgEyeOff(),
              onClick: () => handleHideProject({ projectId: proj.id, hostId: proj.hostId, name: proj.name, hidden: true }),
            },
            {
              label: '从 Orca 移除项目…',
              iconSvg: svgTrash(),
              danger: true,
              onClick: () => { confirmProjectRemoval = proj.id; render() },
            },
          ]

          const moreBtn = document.createElement('button')
          moreBtn.type = 'button'
          moreBtn.className = 'row-action row-more-btn'
          moreBtn.title = '项目操作'
          moreBtn.setAttribute('aria-label', `${proj.name} 项目操作`)
          moreBtn.appendChild(svgMore())
          moreBtn.addEventListener('click', (e) => {
            e.stopPropagation()
            openContextMenu(moreBtn, getProjMenu(), projRow)
          })
          projRow.appendChild(moreBtn)

          projRow.addEventListener('contextmenu', (e) => {
            e.preventDefault()
            e.stopPropagation()
            openContextMenu({ x: e.clientX, y: e.clientY }, getProjMenu(), projRow)
          })
        }

        projRow.addEventListener('click', () => {
          if (proj.primaryWorkspaceId) {
            void handleOpenRow({ workspaceId: proj.primaryWorkspaceId })
            return
          }
          toggleProjectExpanded(proj.id)
        })

        projSection.appendChild(projRow)
        if (confirmProjectRemoval === proj.id) projSection.appendChild(renderProjectRemovalConfirm(proj))

        if (isExpanded && proj.visibleWorkspaces.length > 0) {
          const children = document.createElement('div')
          children.className = 'proj-children'
          for (const ws of proj.visibleWorkspaces) {
            children.appendChild(renderWorkspaceRow(ws, pendingSet))
          }
          projSection.appendChild(children)
        }
      }
    }
  }

  frag.appendChild(projSection)

  // Section 2: 最近 (可折叠)
  const filteredRecent = (state.recent || []).filter((item) => {
    if (!q) return true
    return (
      (item.title || '').toLowerCase().includes(q) ||
      (item.projectName || '').toLowerCase().includes(q)
    )
  })

  if (filteredRecent.length > 0) {
    const { section: recentSection, isExpanded: recentExpanded } = createCollapsibleSection(
      'recent',
      '最近',
      filteredRecent.length,
      Boolean(q)
    )

    for (const item of filteredRecent) {
      if (!firstMatchedOpenTarget && item.workspaceId) {
        firstMatchedOpenTarget = {
          workspaceId: item.workspaceId,
          sessionId: item.sessionId,
          agent: item.agent,
          running: item.running,
        }
      }
      if (!recentExpanded) continue

      const rowKey = `recent:${item.id}`
      const row = document.createElement('div')
      row.className = 'recent-row' + (item.isActive ? ' active' : '')
      row.title = item.projectName && !item.hideProjectTag ? `${item.title} · ${item.projectName}` : item.title

      const isPending = item.workspaceId ? pendingSet.has(item.workspaceId) : false
      row.appendChild(createDot(item.state, isPending))

      if (item.isPinned) {
        const pin = document.createElement('span')
        pin.className = 'pin-badge'
        pin.title = '已置顶'
        pin.appendChild(svgPin())
        row.appendChild(pin)
      }

      const label = document.createElement('span')
      label.className = 'label'
      label.textContent = item.title
      row.appendChild(label)

      if (item.projectName && !item.hideProjectTag) {
        const tag = document.createElement('span')
        tag.className = 'proj-tag'
        tag.textContent = item.projectName
        row.appendChild(tag)
      }

      if (item.workspaceId) {
        const getRecentMenu = () =>
          buildSessionMenuItems({
            rowKey,
            workspaceId: item.workspaceId,
            name: item.workspaceName || item.title,
            isPinned: item.isPinned,
            canDelete: item.canDelete,
            kind: item.kind,
            branch: item.branch,
            onRename: () => startInlineRename(item.workspaceId, item.workspaceName || item.title, label),
          })

        const moreBtn = document.createElement('button')
        moreBtn.type = 'button'
        moreBtn.className = 'row-action row-more-btn'
        moreBtn.title = `操作所在工作区：${item.workspaceName || item.title}`
        moreBtn.setAttribute('aria-label', `${item.title} 更多操作`)
        moreBtn.appendChild(svgMore())
        moreBtn.addEventListener('click', (e) => {
          e.stopPropagation()
          openContextMenu(moreBtn, getRecentMenu(), row)
        })
        row.appendChild(moreBtn)

        row.addEventListener('contextmenu', (e) => {
          e.preventDefault()
          e.stopPropagation()
          openContextMenu({ x: e.clientX, y: e.clientY }, getRecentMenu(), row)
        })
      }

      row.addEventListener('click', () => {
        if (editingWorkspaceId) return
        void handleOpenRow({
          workspaceId: item.workspaceId,
          sessionId: item.sessionId,
          agent: item.agent,
          running: item.running,
        })
      })

      recentSection.appendChild(row)
      if (confirmDelete && confirmDelete.rowKey === rowKey) {
        recentSection.appendChild(renderDeleteConfirmBar(confirmDelete, true))
      }
    }

    frag.appendChild(recentSection)
  }

  // Bottom drawer: 已归档 / 已隐藏 (N)
  const archivedList = (state.archivedWorkspaces || []).filter((w) => {
    if (!q) return true
    return (w.name || '').toLowerCase().includes(q) || (w.projectName || '').toLowerCase().includes(q)
  })
  const hiddenList = (state.hiddenProjects || []).filter((p) => {
    if (!q) return true
    return (p.name || '').toLowerCase().includes(q)
  })
  const drawerTotal = archivedList.length + hiddenList.length

  if (drawerTotal > 0) {
    const drawerExpanded = archiveDrawerOpen || Boolean(q && confirmDelete)
    const drawer = document.createElement('section')
    drawer.className = 'archive-drawer section' + (drawerExpanded ? ' expanded' : '')

    const dHeader = document.createElement('div')
    dHeader.className = 'section-title'
    dHeader.title = drawerExpanded ? '折叠已归档 / 已隐藏列表' : '展开已归档 / 已隐藏列表'
    dHeader.appendChild(svgChevron())

    const dTitle = document.createElement('span')
    dTitle.textContent = '已归档工作区 / 已隐藏项目'
    dHeader.appendChild(dTitle)

    const dCount = document.createElement('span')
    dCount.className = 'section-count'
    dCount.textContent = String(drawerTotal)
    dHeader.appendChild(dCount)

    dHeader.addEventListener('click', () => {
      archiveDrawerOpen = !archiveDrawerOpen
      render()
    })
    drawer.appendChild(dHeader)

    if (drawerExpanded) {
      if (archivedList.length > 0) {
        if (hiddenList.length > 0) {
          const sub = document.createElement('div')
          sub.className = 'archive-sublabel'
          sub.textContent = '已归档工作区（仅此侧栏）'
          drawer.appendChild(sub)
        }
        for (const ws of archivedList) {
          const rowKey = `arch:${ws.id}`
          const row = document.createElement('div')
          row.className = 'arch-row'
          row.title = ws.projectName ? `${ws.name} · ${ws.projectName}` : ws.name

          row.appendChild(createDot(ws.state, false))

          const label = document.createElement('span')
          label.className = 'label'
          label.textContent = ws.name
          label.style.cursor = 'pointer'
          label.addEventListener('click', () => {
            void handleUnarchiveWorkspace({ workspaceId: ws.id, name: ws.name, activate: true })
          })
          row.appendChild(label)

          if (ws.projectName) {
            const tag = document.createElement('span')
            tag.className = 'proj-tag'
            tag.textContent = ws.projectName
            row.appendChild(tag)
          }

          const restoreBtn = document.createElement('button')
          restoreBtn.type = 'button'
          restoreBtn.className = 'mini-btn'
          restoreBtn.textContent = '恢复'
          restoreBtn.title = '取消归档并放回列表'
          restoreBtn.addEventListener('click', (e) => {
            e.stopPropagation()
            void handleUnarchiveWorkspace({ workspaceId: ws.id, name: ws.name, activate: false })
          })
          row.appendChild(restoreBtn)

          if (ws.canDelete) {
            const delBtn = document.createElement('button')
            delBtn.type = 'button'
            delBtn.className = 'mini-btn danger'
            delBtn.textContent = '删除工作区'
            delBtn.title = '删除整个工作区'
            delBtn.addEventListener('click', (e) => {
              e.stopPropagation()
              openDeleteConfirm({
                rowKey,
                workspaceId: ws.id,
                name: ws.name,
                kind: ws.kind,
                branch: ws.branch,
              })
            })
            row.appendChild(delBtn)
          }

          drawer.appendChild(row)
          if (confirmDelete && confirmDelete.rowKey === rowKey) {
            drawer.appendChild(renderDeleteConfirmBar(confirmDelete, true))
          }
        }
      }

      if (hiddenList.length > 0) {
        if (archivedList.length > 0) {
          const sub = document.createElement('div')
          sub.className = 'archive-sublabel'
          sub.textContent = '已隐藏项目'
          drawer.appendChild(sub)
        }
        for (const p of hiddenList) {
          const row = document.createElement('div')
          row.className = 'hidden-proj-row'
          row.title = p.path || p.name
          row.appendChild(svgFolder())

          const label = document.createElement('span')
          label.className = 'label'
          label.textContent = p.name
          row.appendChild(label)

          const showBtn = document.createElement('button')
          showBtn.type = 'button'
          showBtn.className = 'mini-btn'
          showBtn.textContent = '显示'
          showBtn.addEventListener('click', (e) => {
            e.stopPropagation()
            void handleHideProject({ projectId: p.id, hostId: p.hostId, name: p.name, hidden: false })
          })
          row.appendChild(showBtn)

          drawer.appendChild(row)
        }
      }
    }

    frag.appendChild(drawer)
  }

  lastHasMatches = Boolean(
    firstMatchedOpenTarget || filteredBots.length > 0 || filteredProjects.length > 0 || filteredRecent.length > 0
  )
  updateQuickPromptUi()
  $listRoot.replaceChildren(frag)
}

async function fetchState() {
  try {
    state = await api.plugin.request('sidebar.getState')
    render()
  } catch (err) {
    showToast(`读取工作区失败：${err?.message || err}`, { isError: true })
  }
}

$newBtn.addEventListener('click', () => {
  void handleQuickCreate({})
})

$toggleLeftBtn.addEventListener('click', async () => {
  try {
    await api.plugin.request('sidebar.toggleLeftSidebar')
  } catch (err) {
    showToast(`切换左侧栏失败：${err?.message || err}`, { isError: true })
  }
})

$refreshBtn.addEventListener('click', () => {
  void fetchState()
})

$quickInput.addEventListener('input', () => {
  filterText = $quickInput.value
  render()
  updateQuickPromptUi()
})

$quickInput.addEventListener('keydown', (e) => {
  if (e.isComposing) return
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    const prompt = $quickInput.value.trim()
    if (prompt) {
      e.preventDefault()
      void handleQuickCreate({ prompt })
    }
  } else if (e.key === 'Enter') {
    const prompt = $quickInput.value.trim()
    if (!prompt) return
    e.preventDefault()
    if (firstMatchedOpenTarget) {
      void handleOpenRow(firstMatchedOpenTarget)
    }
  } else if (e.key === 'Escape' && $quickInput.value) {
    e.preventDefault()
    $quickInput.value = ''
    filterText = ''
    render()
    updateQuickPromptUi()
  }
})

$quickPromptBtn.addEventListener('click', () => {
  const prompt = $quickInput.value.trim()
  if (prompt) {
    void handleQuickCreate({ prompt })
  }
})

api.on('theme', (payload) => {
  syncThemeClass(payload?.colorScheme)
})

api.plugin.on('sidebar.state', (nextState) => {
  if (nextState) {
    state = nextState
    render()
  }
})

void (async () => {
  syncThemeClass(document.documentElement.classList.contains('light') ? 'light' : 'dark')
  await loadExpanded()
  await fetchState()
})()
