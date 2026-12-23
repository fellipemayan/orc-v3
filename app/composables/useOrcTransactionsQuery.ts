import type { TxStatus } from '~/composables/useOrcAccountsLedger'

export interface TransactionsFilter {
  accountId: string
  categoryId: string
  status: TxStatus | ''
  search: string
  dateFrom: string
  dateTo: string
}

export function useOrcTransactionsQuery() {
  const supabase = useSupabaseClient()

  const rows = useState<Array<Record<string, any>>>('orc-tx-audit-rows', () => [])
  const loading = useState<boolean>('orc-tx-audit-loading', () => false)
  const errorMessage = useState<string>('orc-tx-audit-error', () => '')

  const filters = useState<TransactionsFilter>('orc-tx-audit-filters', () => ({
    accountId: '',
    categoryId: '',
    status: '',
    search: '',
    dateFrom: '',
    dateTo: '',
  }))

  async function fetchAuditTransactions() {
    loading.value = true
    errorMessage.value = ''

    try {
      let query = supabase
        .from('transactions')
        .select('*')
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })

      if (filters.value.accountId) query = query.eq('account_id', filters.value.accountId)
      if (filters.value.categoryId) query = query.eq('category_id', filters.value.categoryId)
      if (filters.value.status) query = query.eq('status', filters.value.status)
      if (filters.value.dateFrom) query = query.gte('date', filters.value.dateFrom)
      if (filters.value.dateTo) query = query.lte('date', filters.value.dateTo)
      if (filters.value.search.trim()) {
        const term = `%${filters.value.search.trim()}%`
        query = query.or(`payee.ilike.${term},memo.ilike.${term}`)
      }

      const { data, error } = await query
      if (error) throw error
      rows.value = (data ?? []) as Array<Record<string, any>>
    } catch (err: any) {
      errorMessage.value = err?.message ?? 'Erro ao carregar movimentações.'
    } finally {
      loading.value = false
    }
  }

  function resetFilters() {
    filters.value = {
      accountId: '',
      categoryId: '',
      status: '',
      search: '',
      dateFrom: '',
      dateTo: '',
    }
  }

  return {
    rows,
    loading,
    errorMessage,
    filters,
    fetchAuditTransactions,
    resetFilters,
  }
}