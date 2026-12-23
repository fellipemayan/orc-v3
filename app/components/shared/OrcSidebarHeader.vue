<script setup lang="ts">
import { formatCentsToBrl } from '~/utils/currency'

export interface OrcAccountItem {
  id: string
  name: string
  type: string
  balance_cents?: number
  balance?: number
  statement_balance?: number
  opening_balance?: number
  sort_order?: number
}

const props = withDefaults(
  defineProps<{
    accounts?: OrcAccountItem[]
    userEmail?: string | null
    userName?: string | null
    modelValueDark?: boolean
    mobileOpen?: boolean
    collapsed?: boolean
    title?: string
    includeFutureBalances?: boolean
    asOfDate?: string
  }>(),
  {
    accounts: () => [],
    userEmail: '',
    userName: '',
    modelValueDark: false,
    mobileOpen: false,
    collapsed: false,
    title: 'ORC',
    includeFutureBalances: false,
    asOfDate: undefined,
  },
)

const emit = defineEmits<{
  'update:modelValueDark': [value: boolean]
  'update:mobileOpen': [value: boolean]
  'update:collapsed': [value: boolean]
  'create-account': []
  'select-account': [accountId: string]
  'reorder-accounts': [orderedIds: string[]]
  'sign-out': []
}>()

const route = useRoute()
const logoutDialog = ref<HTMLDialogElement | null>(null)
const signingOut = ref(false)
const profilePopover = ref<HTMLElement | null>(null)
const profileMenuOpen = ref(false)
const draggingAccountId = ref<string | null>(null)

const TYPE_LABELS: Record<string, string> = {
  checking: 'Conta corrente',
  savings: 'Reserva',
  credit: 'Cartão de crédito',
  credit_card: 'Cartão de crédito',
  investment: 'Investimentos',
  cash: 'Dinheiro',
}

const { isDark: themeIsDark, toggleTheme: toggleGlobalTheme } = useOrcTheme()

function handleToggleTheme() {
  toggleGlobalTheme()
  emit('update:modelValueDark', themeIsDark.value)
}

function resolveAccountBalanceCents(acc: OrcAccountItem): number {
  const candidates: Array<unknown> = [
    acc.balance_cents,
    acc.balance,
    acc.statement_balance,
    acc.opening_balance,
  ]

  for (const value of candidates) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value
    }
    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (trimmed !== '' && Number.isFinite(Number(trimmed))) {
        return Number(trimmed)
      }
    }
  }

  return 0
}

const { getBalanceForAccount, transactions } = useOrcAccountsLedger()

const accountGroups = computed(() => {
  const map = new Map<
    string,
    { key: string; label: string; totalCents: number; items: Array<OrcAccountItem & { balanceCents: number }> }
  >()

  for (const acc of props.accounts) {
    const rawType = (acc.type || 'checking').toLowerCase()

    // Se houver transações carregadas no ledger, calcula o saldo com corte de data
    const balanceCents =
      transactions.value.length > 0
        ? getBalanceForAccount(acc as any, {
            asOfDate: props.asOfDate,
            includeFuture: props.includeFutureBalances,
          }).current
        : resolveAccountBalanceCents(acc)

    const current = map.get(rawType) ?? {
      key: rawType,
      label: TYPE_LABELS[rawType] ?? rawType,
      totalCents: 0,
      items: [],
    }
    current.totalCents += balanceCents
    current.items.push({ ...acc, balanceCents })
    map.set(rawType, current)
  }

  return Array.from(map.values())
})

const userInitials = computed(() => {
  const source = (props.userName || props.userEmail || 'U').trim()
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || 'U'
})

function toggleTheme() {
  emit('update:modelValueDark', !props.modelValueDark)
}

function closeLogoutDialog() {
  logoutDialog.value?.close()
}

async function confirmSignOut() {
  signingOut.value = true
  try {
    emit('sign-out')
    logoutDialog.value?.close()
  } finally {
    signingOut.value = false
  }
}

function onDragStart(id: string) {
  draggingAccountId.value = id
}

function onDropOnAccount(targetId: string) {
  const sourceId = draggingAccountId.value
  draggingAccountId.value = null
  if (!sourceId || sourceId === targetId) return

  const ordered = props.accounts.map((a) => a.id)
  const fromIdx = ordered.indexOf(sourceId)
  const toIdx = ordered.indexOf(targetId)
  if (fromIdx === -1 || toIdx === -1) return

  ordered.splice(fromIdx, 1)
  ordered.splice(toIdx, 0, sourceId)
  emit('reorder-accounts', ordered)
}

function onProfileToggle(event: ToggleEvent) {
  profileMenuOpen.value = event.newState === 'open'
}

function closeProfilePopover() {
  profilePopover.value?.hidePopover()
}

function openLogoutDialog() {
  closeProfilePopover()
  logoutDialog.value?.showModal()
}

watch(
  () => route.fullPath,
  () => {
    emit('update:mobileOpen', false)
    profileMenuOpen.value = false
  },
)
</script>

<template>
  <!-- Barra superior no mobile -->
  <header class="mobile-topbar">
    <button
      type="button"
      class="icon-btn"
      aria-label="Abrir menu de navegação"
      @click="emit('update:mobileOpen', !mobileOpen)"
    >
      <span class="material-symbols-outlined">menu</span>
    </button>

    <NuxtLink to="/" class="brand-link">
      <span class="material-symbols-outlined is-filled">account_balance_wallet</span>
      <span>{{ title }}</span>
    </NuxtLink>

    <button
      type="button"
      class="icon-btn"
      :aria-label="modelValueDark ? 'Ativar tema claro' : 'Ativar tema escuro'"
      @click="toggleTheme"
    >
      <span class="material-symbols-outlined">
        {{ modelValueDark ? 'light_mode' : 'dark_mode' }}
      </span>
    </button>
  </header>

  <div
    v-if="mobileOpen"
    class="sidebar-backdrop"
    aria-hidden="true"
    @click="emit('update:mobileOpen', false)"
  />

  <!-- Sidebar operando como header principal -->
  <aside
    class="orc-sidebar"
    :class="{ 'is-open': mobileOpen, 'is-collapsed': collapsed }"
    aria-label="Cabeçalho e navegação principal"
  >
    <div class="sidebar-brand">
      <NuxtLink v-show="!collapsed" to="/" class="brand-link">
        <span class="material-symbols-outlined is-filled">account_balance_wallet</span>
        <span>{{ title }}</span>
      </NuxtLink>

      <button
        type="button"
        class="icon-btn desktop-collapse-btn"
        :title="collapsed ? 'Exibir sidebar' : 'Ocultar sidebar'"
        :aria-label="collapsed ? 'Exibir sidebar' : 'Ocultar sidebar'"
        @click="emit('update:collapsed', !collapsed)"
      >
        <span class="material-symbols-outlined">
          {{ collapsed ? 'left_panel_open' : 'left_panel_close' }}
        </span>
      </button>

      <button
        type="button"
        class="icon-btn mobile-close-btn"
        aria-label="Fechar menu"
        @click="emit('update:mobileOpen', false)"
      >
        <span class="material-symbols-outlined">close</span>
      </button>
    </div>

    <nav class="sidebar-nav" aria-label="Seções principais">
      <NuxtLink
        to="/"
        class="nav-item"
        :class="{ 'is-active': route.path === '/' }"
      >
        <span class="material-symbols-outlined">pie_chart</span>
        <span>Orçamento</span>
      </NuxtLink>

      <NuxtLink
        to="/movimentacoes"
        class="nav-item"
        :class="{ 'is-active': route.path.startsWith('/movimentacoes') }"
      >
        <span class="material-symbols-outlined">receipt_long</span>
        <span>Movimentações</span>
      </NuxtLink>

      <div class="accounts-section">
        <div class="accounts-header">
          <NuxtLink
            to="/contas"
            class="nav-item accounts-link"
            :class="{ 'is-active': route.path.startsWith('/contas') }"
          >
            <span class="material-symbols-outlined">account_balance</span>
            <span>Contas</span>
          </NuxtLink>

          <button
            type="button"
            class="icon-btn"
            title="Nova conta"
            aria-label="Criar nova conta"
            @click="emit('create-account')"
          >
            <span class="material-symbols-outlined">add</span>
          </button>
        </div>

        <div class="account-accordions">
          <details
            v-for="group in accountGroups"
            :key="group.key"
            class="account-accordion"
            open
          >
            <summary class="accordion-summary">
              <span class="accordion-left">
                <span class="material-symbols-outlined is-sm chevron">expand_more</span>
                <span>{{ group.label }}</span>
              </span>
              <span
                class="accordion-total tabular-nums"
                :class="{ 'is-negative': group.totalCents < 0 }"
              >
                {{ formatCentsToBrl(group.totalCents) }}
              </span>
            </summary>

            <ul class="account-list">
              <li
                v-for="acc in group.items"
                :key="acc.id"
                draggable="true"
                :class="{ 'is-dragging': draggingAccountId === acc.id }"
                @dragstart="onDragStart(acc.id)"
                @dragover.prevent
                @drop.prevent="onDropOnAccount(acc.id)"
                @dragend="draggingAccountId = null"
              >
                <button
                  type="button"
                  class="account-row"
                  @click="emit('select-account', acc.id)"
                >
                  <span class="material-symbols-outlined is-sm drag-handle" aria-hidden="true">
                    drag_indicator
                  </span>
                  <span class="account-name">{{ acc.name }}</span>
                  <span
                    class="account-balance tabular-nums"
                    :class="{ 'is-negative': acc.balanceCents < 0 }"
                  >
                    {{ formatCentsToBrl(acc.balanceCents) }}
                  </span>
                </button>
              </li>
            </ul>
          </details>

          <p v-if="accountGroups.length === 0" class="empty-accounts">
            Nenhuma conta cadastrada.
          </p>
        </div>
      </div>
    </nav>

    <!-- Perfil com menu popover ancorado -->
    <footer class="sidebar-footer">
      <div
        id="orc-profile-popover"
        ref="profilePopover"
        popover="auto"
        role="menu"
        class="profile-popover"
        @toggle="onProfileToggle"
      >
        <button
          type="button"
          class="footer-btn"
          role="menuitem"
          :aria-pressed="modelValueDark"
          @click="handleToggleTheme"
        >
          <span class="material-symbols-outlined">
            {{ modelValueDark ? 'light_mode' : 'dark_mode' }}
          </span>
          <span>{{ modelValueDark ? 'Tema claro' : 'Tema escuro' }}</span>
        </button>

        <NuxtLink
          to="/configuracoes"
          class="btn footer-btn"
          role="menuitem"
          :class="{ 'is-active': route.path.startsWith('/configuracoes') }"
          @click="closeProfilePopover"
        >
          <span class="material-symbols-outlined">settings</span>
          <span>Configurações</span>
        </NuxtLink>

        <button
          type="button"
          class="footer-btn btn-danger"
          role="menuitem"
          @click="openLogoutDialog"
        >
          <span class="material-symbols-outlined">logout</span>
          <span>Sair</span>
        </button>
      </div>

      <div class="profile-card">
        <div class="avatar" aria-hidden="true">{{ userInitials }}</div>
        <div class="profile-meta">
          <strong v-if="userName" class="profile-name">{{ userName }}</strong>
          <span class="profile-email" :title="userEmail || undefined">
            {{ userEmail || 'Sessão ativa' }}
          </span>
        </div>

        <button
          type="button"
          class="icon-btn profile-toggle-btn"
          popovertarget="orc-profile-popover"
          :aria-expanded="profileMenuOpen"
          aria-controls="orc-profile-popover"
          aria-label="Abrir opções do perfil"
        >
          <span class="material-symbols-outlined chevron-up" :class="{ 'is-open': profileMenuOpen }">
            keyboard_arrow_up
          </span>
        </button>
      </div>
    </footer>
  </aside>

  <!-- Dialog nativo de confirmação para sair -->
  <dialog ref="logoutDialog" aria-labelledby="logout-dialog-title">
    <h2 id="logout-dialog-title">Sair da conta</h2>
    <form method="dialog" @submit.prevent="confirmSignOut">
      <p class="logout-copy">
        Tem certeza de que deseja encerrar a sessão
        <strong v-if="userEmail">({{ userEmail }})</strong>?
      </p>

      <menu>
        <button type="button" :disabled="signingOut" @click="closeLogoutDialog">
          Cancelar
        </button>
        <button type="submit" class="btn-danger" :disabled="signingOut">
          <span class="material-symbols-outlined is-sm">logout</span>
          <span>{{ signingOut ? 'Saindo...' : 'Confirmar saída' }}</span>
        </button>
      </menu>
    </form>
  </dialog>
</template>

<style scoped>
.mobile-topbar,
.sidebar-backdrop {
  display: none;
}

.orc-sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  width: 17.5rem;
  height: 100dvh;
  padding: 1rem 0.85rem;
  gap: 1rem;
  background-color: var(--color-surface);
  border-right: 1px solid var(--color-border);
  overflow: hidden;
  transition: width 180ms ease, padding 180ms ease;
}

.sidebar-brand,
.sidebar-footer {
  flex-shrink: 0;
}

.sidebar-brand {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.25rem 0.35rem;
}

.brand-link {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--color-text);
  text-decoration: none;
  font-size: 1.05rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.desktop-collapse-btn {
  display: inline-flex;
}

.mobile-close-btn {
  display: none;
}

.sidebar-nav {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.55rem 0.7rem;
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  text-decoration: none;
  font-size: 0.9rem;
  font-weight: 500;
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.nav-item:hover {
  background-color: var(--color-surface-hover);
  color: var(--color-text);
}

.nav-item.is-active {
  background-color: var(--color-surface-muted);
  color: var(--color-text);
  font-weight: 600;
}

.accounts-section {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin-top: 0.35rem;
  flex: 1 1 auto;
  min-height: 0;
}

.accounts-header {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  flex-shrink: 0;
}

.accounts-link {
  flex: 1 1 auto;
}

.account-accordions {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding-left: 0.25rem;
  padding-right: 0.15rem;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  scrollbar-gutter: stable;
}

.account-accordion {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background-color: var(--color-bg);
  overflow: hidden;
}

.accordion-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.65rem;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--color-text-muted);
  cursor: pointer;
  list-style: none;
  user-select: none;
}

.accordion-summary::-webkit-details-marker {
  display: none;
}

.accordion-left {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.account-accordion[open] .chevron {
  transform: rotate(0deg);
}

.account-accordion:not([open]) .chevron {
  transform: rotate(-90deg);
}

.chevron {
  transition: transform var(--transition-fast);
}

.accordion-total {
  font-size: 0.78rem;
  color: var(--color-text);
}

.account-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--color-border);
  background-color: var(--color-surface);
}

.account-list li.is-dragging {
  opacity: 0.4;
}

.account-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  width: 100%;
  min-height: unset;
  padding: 0.48rem 0.6rem;
  border: 0;
  border-bottom: 1px solid oklch(from var(--color-border) l c h / 0.55);
  border-radius: 0;
  background: transparent;
  font-size: 0.83rem;
  text-align: left;
}

.account-list li:last-child .account-row {
  border-bottom: 0;
}

.account-row:hover:not(:disabled) {
  background-color: var(--color-surface-hover);
  border-color: transparent;
}

.drag-handle {
  color: var(--color-text-muted);
  opacity: 0.45;
  cursor: grab;
  flex-shrink: 0;
}

.account-list li:hover .drag-handle {
  opacity: 1;
}

.account-name {
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.account-balance {
  font-weight: 500;
  white-space: nowrap;
}

.empty-accounts {
  padding: 0.5rem 0.65rem;
  font-size: 0.8rem;
  color: var(--color-text-muted);
}

.sidebar-footer {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--color-border);
}

.profile-card {
  anchor-name: --orc-profile-anchor;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.45rem;
  border-radius: var(--radius-md);
  background-color: var(--color-surface-muted);
}

.avatar {
  display: grid;
  place-items: center;
  flex: 0 0 2.15rem;
  width: 2.15rem;
  height: 2.15rem;
  border-radius: var(--radius-pill);
  background-color: var(--color-primary);
  color: var(--color-text-inverse);
  font-size: 0.8rem;
  font-weight: 600;
}

.profile-meta {
  display: grid;
  min-width: 0;
  flex: 1 1 auto;
}

.profile-name {
  font-size: 0.84rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-email {
  font-size: 0.76rem;
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-toggle-btn {
  flex-shrink: 0;
}

.chevron-up {
  transition: transform var(--transition-fast);
}

.chevron-up.is-open {
  transform: rotate(180deg);
}

.profile-popover {
  position: fixed;
  inset: auto;
  margin: 0 0 0.5rem 0;
  width: 15.5rem;
  padding: 0.5rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background-color: var(--color-surface);
  color: var(--color-text);
  box-shadow: var(--shadow-dialog);
  transform-origin: bottom right;
  opacity: 0;
  transform: translateY(4px) scale(0.95);
  transition:
    opacity 150ms ease,
    transform 170ms cubic-bezier(0.16, 1, 0.3, 1),
    overlay 150ms allow-discrete,
    display 150ms allow-discrete;
}

.profile-popover:popover-open {
  display: grid;
  gap: 0.35rem;
  opacity: 1;
  transform: translateY(0) scale(1);
}

@starting-style {
  .profile-popover:popover-open {
    opacity: 0;
    transform: translateY(4px) scale(0.95);
  }
}

@supports (position-anchor: --orc-profile-anchor) {
  .profile-popover {
    position-anchor: --orc-profile-anchor;
    position-area: top span-right;
    position-try-fallbacks: flip-block, flip-inline;
    width: anchor-size(width);
    min-width: 14.5rem;
  }

  .orc-sidebar.is-collapsed .profile-popover {
    position-area: right bottom;
    margin: 0 0 0 0.5rem;
    transform-origin: bottom left;
  }
}

.footer-btn {
  justify-content: flex-start;
  text-decoration: none;
  width: 100%;
}

.footer-btn.is-active {
  background-color: var(--color-surface-muted);
  font-weight: 600;
}

.logout-copy {
  font-size: 0.9rem;
  color: var(--color-text-muted);
}

/* Recolher no desktop */
.orc-sidebar.is-collapsed {
  width: 4.25rem;
  padding-inline: 0.5rem;
}

.orc-sidebar.is-collapsed .sidebar-brand {
  justify-content: center;
  padding-inline: 0;
}

.orc-sidebar.is-collapsed .nav-item,
.orc-sidebar.is-collapsed .footer-btn {
  justify-content: center;
  padding-inline: 0;
}

.orc-sidebar.is-collapsed .nav-item span:not(.material-symbols-outlined),
.orc-sidebar.is-collapsed .footer-btn span:not(.material-symbols-outlined),
.orc-sidebar.is-collapsed .accounts-header .icon-btn,
.orc-sidebar.is-collapsed .account-accordions,
.orc-sidebar.is-collapsed .profile-meta,
.orc-sidebar.is-collapsed .profile-toggle-btn {
  display: none;
}

.orc-sidebar.is-collapsed .profile-card {
  justify-content: center;
  padding: 0.35rem;
}

@media (max-width: 900px) {
  .mobile-topbar {
    position: sticky;
    top: 0;
    height: var(--app-header-height);
    z-index: 30;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.55rem 0.85rem;
    background-color: var(--color-surface);
    border-bottom: 1px solid var(--color-border);
  }

  .desktop-collapse-btn {
    display: none;
  }

  .mobile-close-btn {
    display: inline-flex;
  }

  .sidebar-backdrop {
    position: fixed;
    inset: 0;
    z-index: 39;
    display: block;
    background-color: oklch(0.14 0.01 260 / 0.42);
  }

  .orc-sidebar,
  .orc-sidebar.is-collapsed {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 40;
    width: 17.5rem;
    padding: 1rem 0.85rem;
    transform: translateX(-100%);
  }

  .orc-sidebar.is-open {
    transform: translateX(0);
  }
}
</style>