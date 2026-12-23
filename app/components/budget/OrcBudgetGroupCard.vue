<script setup lang="ts">
import { formatCentsToBrl } from '~/utils/currency'
import type {
  CategoryGroupRecord,
  CategoryKind,
  CategoryRecord,
  MonthCategoryRow,
} from '~/composables/useOrcBudgetPlan'

export interface CategoryProgressView {
  variant: 'idle' | 'under' | 'variable' | 'goal-progress' | 'funded' | 'spent' | 'over'
  allocatedPercent: number
  activityPercent: number
  label: string
}

const props = defineProps<{
  group: CategoryGroupRecord
  categories: CategoryRecord[]
  monthRowByCategoryId: Map<string, MonthCategoryRow>
  getProgress: (categoryId: string) => CategoryProgressView
  collapsed?: boolean
}>()

const emit = defineEmits<{
  'toggle-collapse': [groupId: string]
  'group-drag-start': [groupId: string, event: DragEvent]
  'group-drop': [targetGroupId: string, event: DragEvent]
  'category-drag-start': [categoryId: string, event: DragEvent]
  'category-drop': [targetGroupId: string, targetCategoryId: string, event: DragEvent]
  'create-category': [groupId: string]
  'adjust-group': [groupId: string]
  'edit-group': [groupId: string, name: string]
  'delete-group': [groupId: string, name: string]
  'quick-tx': [categoryId: string]
  'edit-allocation': [categoryId: string, name: string]
  'edit-category-meta': [categoryId: string, groupId: string, name: string]
  'adjust-category': [categoryId: string]
  'cover-category': [categoryId: string]
  'rebalance-category': [categoryId: string, name: string]
  'delete-category': [categoryId: string, name: string]
}>()

const openGroupMenuId = ref<string | null>(null)
const openCategoryMenuId = ref<string | null>(null)
const dragOverGroupId = ref<string | null>(null)
const dragOverCategoryId = ref<string | null>(null)

const menuCoords = reactive<{ top: number; left: number; openUp: boolean }>({
  top: 0,
  left: 0,
  openUp: false,
})

const activeCategory = computed(() =>
  props.categories.find((cat) => cat.id === openCategoryMenuId.value) ?? null,
)

const isCollapsed = computed(() => Boolean(props.collapsed))

function toggleCollapse() {
  const nextCollapsed = !isCollapsed.value
  if (nextCollapsed) closeMenus()
  emit('toggle-collapse', props.group.id)
}

watch(
  () => props.collapsed,
  (collapsed) => {
    if (collapsed) closeMenus()
  },
)

function getRow(catId: string): MonthCategoryRow | undefined {
  return props.monthRowByCategoryId.get(catId)
}

function getCategoryIcon(cat: CategoryRecord): string {
  return (cat.icon ?? getRow(cat.id)?.category_icon ?? '').trim()
}

function getAssigned(catId: string): number {
  return Number(getRow(catId)?.assigned ?? 0)
}

function getActivity(catId: string): number {
  return Number(getRow(catId)?.activity_month ?? 0)
}

function getAvailable(catId: string): number {
  return Number(getRow(catId)?.available ?? 0)
}

function getShortfall(catId: string): number {
  return Number(getRow(catId)?.goal_shortfall ?? 0)
}

const groupTotals = computed(() => {
  let assigned = 0
  let activity = 0
  let available = 0

  for (const cat of props.categories) {
    assigned += getAssigned(cat.id)
    activity += getActivity(cat.id)
    available += getAvailable(cat.id)
  }

  return { assigned, activity, available }
})

function kindBadgeLabel(kind: CategoryKind): string {
  if (kind === 'fixed') return 'Fixa'
  if (kind === 'goal') return 'Meta'
  return 'Variável'
}

function positionMenuFromEvent(event: MouseEvent, estimatedHeight = 260) {
  const trigger = event.currentTarget as HTMLElement | null
  if (!trigger) return

  const rect = trigger.getBoundingClientRect()
  const menuWidth = 220
  const gap = 6
  const spaceBelow = window.innerHeight - rect.bottom
  const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight

  const rawLeft = rect.right - menuWidth
  const left = Math.max(8, Math.min(rawLeft, window.innerWidth - menuWidth - 8))
  const top = openUp ? rect.top - gap : rect.bottom + gap

  menuCoords.left = left
  menuCoords.top = top
  menuCoords.openUp = openUp
}

const menuStyle = computed(() => ({
  top: `${menuCoords.top}px`,
  left: `${menuCoords.left}px`,
  transform: menuCoords.openUp ? 'translateY(-100%)' : 'none',
}))

function toggleGroupMenu(groupId: string, event: MouseEvent) {
  openCategoryMenuId.value = null
  if (openGroupMenuId.value === groupId) {
    openGroupMenuId.value = null
    return
  }
  positionMenuFromEvent(event, 190)
  openGroupMenuId.value = groupId
}

function toggleCategoryMenu(catId: string, event: MouseEvent) {
  openGroupMenuId.value = null
  if (openCategoryMenuId.value === catId) {
    openCategoryMenuId.value = null
    return
  }
  positionMenuFromEvent(event, 280)
  openCategoryMenuId.value = catId
}

function closeMenus() {
  openGroupMenuId.value = null
  openCategoryMenuId.value = null
}

function triggerMenuAction(action: () => void) {
  action()
  closeMenus()
}

function handleWindowPointerDown(event: PointerEvent) {
  const target = event.target as HTMLElement | null
  if (!target) return
  if (target.closest('[data-orc-popover]') || target.closest('[data-orc-menu-trigger]')) {
    return
  }
  closeMenus()
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') closeMenus()
}

onMounted(() => {
  window.addEventListener('pointerdown', handleWindowPointerDown)
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('scroll', closeMenus, true)
  window.addEventListener('resize', closeMenus)
})

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', handleWindowPointerDown)
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('scroll', closeMenus, true)
  window.removeEventListener('resize', closeMenus)
})

function handleGroupDragStart(e: DragEvent) {
  closeMenus()
  emit('group-drag-start', props.group.id, e)
}

function handleGroupDragOver(e: DragEvent) {
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  dragOverGroupId.value = props.group.id
}

function handleGroupDragLeave() {
  if (dragOverGroupId.value === props.group.id) {
    dragOverGroupId.value = null
  }
}

function handleGroupDrop(e: DragEvent) {
  dragOverGroupId.value = null
  dragOverCategoryId.value = null
  emit('group-drop', props.group.id, e)
}

function handleCategoryDragStart(catId: string, e: DragEvent) {
  closeMenus()
  emit('category-drag-start', catId, e)
}

function handleCategoryDragOver(catId: string, e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  dragOverCategoryId.value = catId
}

function handleCategoryDragLeave(catId: string) {
  if (dragOverCategoryId.value === catId) {
    dragOverCategoryId.value = null
  }
}

function handleCategoryDrop(catId: string, e: DragEvent) {
  dragOverGroupId.value = null
  dragOverCategoryId.value = null
  emit('category-drop', props.group.id, catId, e)
}

function rowProgressStyle(catId: string) {
  const p = props.getProgress(catId)
  return {
    '--alloc-pct': `${Math.max(0, Math.min(100, p.allocatedPercent))}%`,
    '--act-pct': `${Math.max(0, Math.min(100, p.activityPercent))}%`,
  }
}
</script>

<template>
  <article
    class="group-card"
    :class="{ 'is-drag-over': dragOverGroupId === group.id }"
    @dragover="handleGroupDragOver"
    @dragleave="handleGroupDragLeave"
    @drop="handleGroupDrop"
  >
    <header class="group-header">
      <div class="group-title-wrap">
        <button
          type="button"
          class="collapse-btn"
          :aria-expanded="!isCollapsed"
          :aria-label="isCollapsed ? 'Expandir grupo' : 'Colapsar grupo'"
          @click.stop="toggleCollapse"
        >
          <span
            class="material-symbols-outlined collapse-icon"
            :class="{ 'is-collapsed': isCollapsed }"
            aria-hidden="true"
          >
            expand_more
          </span>
        </button>
        <button
          type="button"
          class="drag-handle"
          draggable="true"
          title="Arrastar grupo"
          aria-label="Arrastar grupo"
          @dragstart="handleGroupDragStart"
        >
          ⋮⋮
        </button>
        <h3 class="group-title">{{ group.name }}</h3>
        <button
          type="button"
          class="group-add-cat-btn"
          title="Nova categoria neste grupo"
          aria-label="Nova categoria neste grupo"
          @click.stop="emit('create-category', group.id)"
        >
          <span class="material-symbols-outlined" aria-hidden="true">add</span>
        </button>
      </div>

      <span class="summary-col tabular-nums">{{ formatCentsToBrl(groupTotals.assigned) }}</span>
      <span class="summary-col tabular-nums">{{ formatCentsToBrl(groupTotals.activity) }}</span>
      <span class="summary-col tabular-nums" :class="{ 'is-negative': groupTotals.available < 0 }">
        {{ formatCentsToBrl(groupTotals.available) }}
      </span>

      <button
        type="button"
        class="icon-action"
        data-orc-menu-trigger
        aria-label="Ações do grupo"
        :aria-expanded="openGroupMenuId === group.id"
        @click.stop="toggleGroupMenu(group.id, $event)"
      >
        ⋮
      </button>
    </header>

    <div class="collapse-wrap" :class="{ 'is-collapsed': isCollapsed }">
      <div class="collapse-inner">
        <div class="table-wrap">
          <table class="budget-table">
            <colgroup>
              <col class="col-cat">
              <col class="col-num">
              <col class="col-num">
              <col class="col-num">
              <col class="col-actions">
            </colgroup>
            <thead>
              <tr>
                <th scope="col" class="cat-col">
                  <span class="col-label--full">Categoria</span>
                  <span class="col-label--short" aria-hidden="true">Cat.</span>
                </th>
                <th scope="col" class="num-col">
                  <span class="col-label--full">Alocado</span>
                  <span class="col-label--short" aria-hidden="true">Aloc.</span>
                </th>
                <th scope="col" class="num-col">
                  <span class="col-label--full">Atividade</span>
                  <span class="col-label--short" aria-hidden="true">Ativ.</span>
                </th>
                <th scope="col" class="num-col">
                  <span class="col-label--full">Disponível</span>
                  <span class="col-label--short" aria-hidden="true">Disp.</span>
                </th>
                <th scope="col" class="actions-col"><span class="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-if="categories.length === 0"
                @dragover="handleGroupDragOver"
                @drop="handleGroupDrop"
              >
                <td colspan="5" class="empty-row">
                  Nenhuma categoria neste grupo.
                </td>
              </tr>

              <tr
                v-for="cat in categories"
                :key="cat.id"
                class="category-row"
                :class="[
                  `progress--${getProgress(cat.id).variant}`,
                  { 'is-row-drag-over': dragOverCategoryId === cat.id },
                ]"
                :style="rowProgressStyle(cat.id)"
                @dragover="handleCategoryDragOver(cat.id, $event)"
                @dragleave="handleCategoryDragLeave(cat.id)"
                @drop="handleCategoryDrop(cat.id, $event)"
              >
                <td class="cat-cell">
                  <div class="cat-main">
                    <button
                      type="button"
                      class="drag-handle drag-handle--sm"
                      draggable="true"
                      title="Arrastar categoria"
                      aria-label="Arrastar categoria"
                      @dragstart="handleCategoryDragStart(cat.id, $event)"
                    >
                      ⋮⋮
                    </button>

                    <div class="cat-meta">
                      <div class="cat-name-line">
                        <span
                          v-if="getCategoryIcon(cat)"
                          class="cat-icon material-symbols-outlined"
                          aria-hidden="true"
                        >
                          {{ getCategoryIcon(cat) }}
                        </span>
                        <span class="cat-name">{{ cat.name }}</span>
                      </div>

                      <template v-for="progress in [getProgress(cat.id)]" :key="cat.id">
                        <div class="progress-wrap desktop-only">
                          <div class="progress-track" :class="`progress--${progress.variant}`">
                            <span
                              class="progress-fill progress-fill--allocated"
                              :style="{ width: `${progress.allocatedPercent}%` }"
                            />
                            <span
                              class="progress-fill progress-fill--activity"
                              :style="{ width: `${progress.activityPercent}%` }"
                            />
                          </div>
                          <span class="progress-label">{{ progress.label }}</span>
                        </div>
                      </template>
                    </div>
                  </div>
                </td>

                <td class="num-col tabular-nums">
                  <button
                    type="button"
                    class="cell-value-btn"
                    @click="emit('edit-allocation', cat.id, cat.name)"
                  >
                    {{ formatCentsToBrl(getAssigned(cat.id)) }}
                  </button>
                </td>

                <td class="num-col tabular-nums">
                  <button
                    type="button"
                    class="cell-value-btn"
                    :title="`Lançar movimento em ${cat.name}`"
                    :aria-label="`Lançar movimento em ${cat.name}`"
                    @click="emit('quick-tx', cat.id)"
                  >
                    {{ formatCentsToBrl(getActivity(cat.id)) }}
                  </button>
                </td>

                <td
                  class="num-col tabular-nums"
                  :class="{ 'is-negative': getAvailable(cat.id) < 0 }"
                >
                  {{ formatCentsToBrl(getAvailable(cat.id)) }}
                </td>

                <td class="actions-col">
                  <button
                    type="button"
                    class="icon-action"
                    data-orc-menu-trigger
                    aria-label="Ações da categoria"
                    :aria-expanded="openCategoryMenuId === cat.id"
                    @click.stop="toggleCategoryMenu(cat.id, $event)"
                  >
                    ⋮
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <div
        v-if="openGroupMenuId === group.id"
        class="action-popover"
        data-orc-popover
        :style="menuStyle"
        role="menu"
        @pointerdown.stop
      >
        <button
          type="button"
          role="menuitem"
          @click="triggerMenuAction(() => emit('create-category', group.id))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">add</span>
          <span>Nova categoria</span>
        </button>
        <button
          type="button"
          role="menuitem"
          @click="triggerMenuAction(() => emit('adjust-group', group.id))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">tune</span>
          <span>Ajustar metas ao gasto</span>
        </button>
        <button
          type="button"
          role="menuitem"
          @click="triggerMenuAction(() => emit('edit-group', group.id, group.name))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">edit</span>
          <span>Editar grupo</span>
        </button>
        <hr>
        <button
          type="button"
          role="menuitem"
          class="btn-danger"
          @click="triggerMenuAction(() => emit('delete-group', group.id, group.name))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">delete</span>
          <span>Excluir grupo</span>
        </button>
      </div>

      <div
        v-if="activeCategory"
        class="action-popover"
        data-orc-popover
        :style="menuStyle"
        role="menu"
        @pointerdown.stop
      >
        <button
          type="button"
          role="menuitem"
          @click="triggerMenuAction(() => emit('quick-tx', activeCategory!.id))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">receipt_long</span>
          <span>Lançar movimento</span>
        </button>
        <button
          type="button"
          role="menuitem"
          @click="triggerMenuAction(() => emit('edit-allocation', activeCategory!.id, activeCategory!.name))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">payments</span>
          <span>Editar alocação</span>
        </button>
        <button
          type="button"
          role="menuitem"
          @click="triggerMenuAction(() => emit('edit-category-meta', activeCategory!.id, activeCategory!.group_id, activeCategory!.name))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">edit</span>
          <span>Editar categoria</span>
        </button>
        <button
          type="button"
          role="menuitem"
          @click="triggerMenuAction(() => emit('adjust-category', activeCategory!.id))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">tune</span>
          <span>Ajustar ao gasto</span>
        </button>
        <button
          type="button"
          role="menuitem"
          @click="triggerMenuAction(() => emit('cover-category', activeCategory!.id))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">healing</span>
          <span>Cobrir déficit</span>
        </button>
        <button
          v-if="getShortfall(activeCategory.id) !== 0 || getRow(activeCategory.id)?.goal_id"
          type="button"
          role="menuitem"
          @click="triggerMenuAction(() => emit('rebalance-category', activeCategory!.id, activeCategory!.name))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">balance</span>
          <span>Rebalancear meta</span>
        </button>
        <hr>
        <button
          type="button"
          role="menuitem"
          class="btn-danger"
          @click="triggerMenuAction(() => emit('delete-category', activeCategory!.id, activeCategory!.name))"
        >
          <span class="material-symbols-outlined menu-icon" aria-hidden="true">delete</span>
          <span>Excluir categoria</span>
        </button>
      </div>
    </Teleport>
  </article>
</template>

<style scoped>
table td, span {
  font-size: 0.875rem;
}

.group-card {
  --num-col-w: 8rem;
  --actions-col-w: 2rem;
  --cell-pad-x: 0.5rem;
  --bar-alloc: color-mix(in oklch, var(--status-green-text) 35%, transparent);
  --bar-act: var(--status-green-text);
  min-width: 0;
  max-width: 100%;
  border-top: 1px solid var(--color-border);
  background: var(--color-surface);
}

.collapse-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  padding: 0;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
}

.collapse-btn:hover {
  color: var(--color-text);
  background-color: var(--color-surface-hover);
}

.collapse-icon {
  font-size: 1.15rem;
  line-height: 1;
  transition: transform var(--transition-fast);
}

.collapse-icon.is-collapsed {
  transform: rotate(-90deg);
}

.collapse-wrap {
  display: grid;
  grid-template-rows: 1fr;
  min-width: 0;
  transition: grid-template-rows var(--transition-fast);
}

.collapse-wrap.is-collapsed {
  grid-template-rows: 0fr;
}

.collapse-inner {
  min-height: 0;
  min-width: 0;
  overflow: hidden;
}

.cell-value-btn {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  height: 100%;
  padding: 0.25rem var(--cell-pad-x);
  background: transparent;
  border: 0;
  border-radius: 0;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.cell-value-btn:hover {
  background: color-mix(in oklch, var(--color-surface) 80%, var(--color-text) 20%);
}

.actions-col .icon-action,
.group-header .icon-action {
  width: 100%;
  height: 100%;
  padding: 0.25rem 0;
}

.group-card.is-drag-over {
  border-color: var(--color-text);
}

/* Mesma grade de colunas da tabela para alinhar totais verticalmente */
.group-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(3, var(--num-col-w)) var(--actions-col-w);
  align-items: center;
  gap: 0;
  padding: 0;
}

.group-title-wrap {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  min-width: 0;
  padding: 0.25rem 0.5rem;
}

.col-label--short {
  display: none;
}

.group-title {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary-col {
  width: 100%;
  min-width: 0;
  padding: 0.25rem var(--cell-pad-x);
  text-align: right;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.icon-action {
  width: var(--actions-col-w);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem 0;
  border-radius: 0;
  border: 0;
  background-color: transparent;
}

.table-wrap {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow-x: auto;
}

.budget-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
}

.col-num {
  width: var(--num-col-w);
}

.col-actions {
  width: var(--actions-col-w);
}

.budget-table thead {
  background-color: var(--color-surface);
}

.budget-table th,
.budget-table td {
  padding: 0.25rem var(--cell-pad-x);
  border-bottom: 1px dashed var(--color-border-strong);
  vertical-align: middle;
}

.budget-table tbody tr:last-child > td {
  border-bottom: 0;
}

.budget-table th {
  font-size: 0.7rem;
  font-weight: 400;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-muted);
  text-align: left;
  border-bottom-style: solid;
  border-bottom-color: color-mix(in oklch, var(--color-border) 70%, transparent);
}

.cat-col {
  padding-left: 4rem !important;
}

.num-col {
  width: var(--num-col-w);
  text-align: right !important;
  white-space: nowrap;
}

.actions-col {
  width: var(--actions-col-w);
  padding: 0 !important;
}

.category-row {
  --row-bg: var(--color-bg);
  background-color: var(--row-bg);
  transition: background-color var(--transition-fast);
}

.category-row:nth-child(even) {
  --row-bg: var(--color-surface);
}

.category-row:hover {
  --row-bg: var(--color-surface-hover);
}

.category-row > td {
  background-color: var(--row-bg);
}

.category-row.progress--under,
.category-row.progress--goal-progress {
  --bar-alloc: var(--status-yellow-text);
}

.category-row.progress--over {
  --bar-alloc: var(--status-red-text);
  --bar-act: var(--status-red-text);
}

.cat-main {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding-left: 2rem !important;
}

.cat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.5rem;
  height: 1.5rem;
  font-size: 1rem;
  line-height: 1;
  flex-shrink: 0;
}

.cat-meta {
  display: flex;
  flex-wrap: wrap;
  min-width: 0;
  flex: 1;
}

.cat-name-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  min-width: 10rem;
}

.cat-name {
  font-weight: 500;
}

.progress-wrap {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 0.25rem;
  flex-wrap: wrap;
}

.progress-track {
  position: relative;
  width: min(20rem, 100%);
  height: 0.35rem;
  border-radius: 999px;
  background: color-mix(in oklch, var(--color-border) 65%, transparent);
  overflow: hidden;
}

.progress-fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 999px;
}

.progress-fill--allocated {
  background: color-mix(in oklch, var(--status-green-text) 35%, transparent);
}

.progress-fill--activity {
  background: var(--status-green-text);
}

.progress--under .progress-fill--allocated,
.progress--goal-progress .progress-fill--allocated {
  background: var(--status-yellow-text);
}

.progress--over .progress-fill--allocated,
.progress--over .progress-fill--activity {
  background: var(--status-red-text);
}

.progress-label {
  font-size: 0.78rem;
  color: var(--color-text-muted);
}

.drag-handle {
  background: transparent;
  border: 0;
  color: var(--color-text-muted);
  cursor: grab;
  padding: 0.25rem;
  line-height: 1;
  user-select: none;
  -webkit-user-drag: element;
}

.drag-handle--sm {
  font-size: 0.85rem;
  max-height: 1.75rem;
}

.action-popover {
  position: fixed;
  z-index: 1000;
  min-width: 13.75rem;
  display: grid;
  gap: 0.1rem;
  padding: 0.35rem;
  border: 1px solid var(--color-border-strong, var(--color-border));
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: 0 8px 24px color-mix(in oklch, var(--color-text) 14%, transparent);
}

.action-popover button {
  display: flex;
  justify-content: start;
  width: 100%;
  text-align: left;
  padding: 0.5rem;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text);
  font-size: 0.88rem;
  cursor: pointer;
}

.action-popover button:hover {
  background: color-mix(in oklch, var(--color-surface) 84%, var(--color-text) 16%);
}

.menu-icon {
  font-size: 1.05rem;
  flex-shrink: 0;
  opacity: 0.8;
}

.btn-danger {
  color: var(--status-red-text);
}

.is-negative {
  color: var(--status-red-text);
  font-weight: 600;
}

.is-row-drag-over td {
  box-shadow: inset 0 2px 0 var(--color-text);
}

.empty-row {
  text-align: center;
  color: var(--color-text-muted);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.group-add-cat-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  padding: 0;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  transition: opacity var(--transition-fast), color var(--transition-fast), background-color var(--transition-fast);
}

.group-add-cat-btn .material-symbols-outlined {
  font-size: 1.05rem;
  line-height: 1;
}

.group-add-cat-btn:hover {
  color: var(--color-text);
  background-color: var(--color-surface-hover);
}

@media (hover: hover) and (pointer: fine) {
  .group-add-cat-btn {
    opacity: 0;
    pointer-events: none;
  }

  .group-header:hover .group-add-cat-btn,
  .group-header:focus-within .group-add-cat-btn {
    opacity: 1;
    pointer-events: auto;
  }
}

@media (max-width: 720px) {
  .group-card {
    --num-col-w: 5.75rem;
    --actions-col-w: 1.5rem;
    --cell-pad-x: 0.25rem;
  }

  .desktop-only {
    display: none;
  }

  /* Barra na base da linha sem criar 6ª coluna */
  .category-row > td {
    background-image:
      linear-gradient(to right, var(--bar-alloc) 0 var(--alloc-pct, 0%), transparent var(--alloc-pct, 0%)),
      linear-gradient(to right, var(--bar-act) 0 var(--act-pct, 0%), transparent var(--act-pct, 0%));
    background-repeat: no-repeat;
    background-position: left bottom, left bottom;
    background-size: 100% 2px, 100% 2px;
  }

  .col-label--full {
    display: none;
  }

  .col-label--short {
    display: inline;
    font-size: 0.75rem;
  }

  .budget-table th {
    padding-inline: var(--cell-pad-x);
    letter-spacing: 0.02em;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .group-title-wrap {
    gap: 0.2rem;
    padding: 0.25rem;
  }

  .summary-col,
  .budget-table th,
  .budget-table td,
  .cell-value-btn {
    font-size: 0.75rem;
  }

  .cat-meta {
    display: flex;
    flex-direction: column;
  }

  .cat-col {
    padding-left: 0.5rem !important;
  }

  .cat-main {
    padding-left: 0 !important;
    gap: 0.25rem;
  }

  .cat-name-line {
    min-width: 0;
    flex-wrap: nowrap;
  }

  .cat-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .drag-handle {
    display: none;
  }

  .category-row {
    touch-action: pan-y;
  }

  .category-row.is-long-press-dragging {
    touch-action: none;
  }
}
</style>