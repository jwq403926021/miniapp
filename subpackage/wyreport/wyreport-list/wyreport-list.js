const api = require('../wyreport-api')

function emptyQuery () {
  return {
    order_no: '',
    report_no: '',
    policy_no: '',
    insured_name: '',
    region: '',
    province: '',
    city: '',
    insurance_type: '',
    status: '',
    report_time_from: '',
    report_time_to: '',
    accident_time_from: '',
    accident_time_to: ''
  }
}

function uniqueValues (values) {
  const result = []
  values.forEach(value => {
    if (value && result.indexOf(value) < 0) result.push(value)
  })
  return result
}

function buildListParams (query, page, size) {
  const params = { page: page, size: size }
  Object.keys(query).forEach(key => {
    const value = query[key]
    if (value !== '' && value !== null && value !== undefined) {
      params[key] = value
    }
  })
  return params
}

function countActiveQuery (query) {
  return Object.keys(query).filter(key => {
    const value = query[key]
    return value !== '' && value !== null && value !== undefined
  }).length
}

function normalizeRows (rows) {
  return (Array.isArray(rows) ? rows : []).map(row => {
    const submitted = Boolean(Number(row.status))
    const filingAmountText = row.filing_amount === null || row.filing_amount === undefined
      ? ''
      : Number(row.filing_amount).toFixed(2)
    return Object.assign({}, row, {
      _submitted: submitted,
      _status_text: submitted ? '已提交案件' : '暂存',
      _type_name: api.typeName(row.insurance_type) || '-',
      _filing_amount_text: filingAmountText
    })
  })
}

function buildFilterUi (areas, draft) {
  const regionOptions = ['不限'].concat(uniqueValues((areas || []).map(item => item.region)))
  if (draft.region && regionOptions.indexOf(draft.region) < 0) regionOptions.push(draft.region)

  let provinceOptions = ['不限']
  if (draft.region) {
    const provinces = uniqueValues((areas || [])
      .filter(item => item.region === draft.region)
      .map(item => item.province))
    provinceOptions = provinceOptions.concat(provinces)
    if (draft.province && provinceOptions.indexOf(draft.province) < 0) provinceOptions.push(draft.province)
  }

  let cityOptions = ['不限']
  if (draft.region && draft.province) {
    const cities = uniqueValues((areas || [])
      .filter(item => item.region === draft.region && item.province === draft.province)
      .map(item => item.city))
    cityOptions = cityOptions.concat(cities)
    if (draft.city && cityOptions.indexOf(draft.city) < 0) cityOptions.push(draft.city)
  }

  let typeIndex = 0
  if (draft.insurance_type !== '' && draft.insurance_type !== null && draft.insurance_type !== undefined) {
    const found = api.INSURANCE_TYPES.findIndex(item => String(item.value) === String(draft.insurance_type))
    typeIndex = found >= 0 ? found + 1 : 0
  }

  let statusIndex = 0
  if (String(draft.status) === '0') statusIndex = 1
  if (String(draft.status) === '1') statusIndex = 2

  return {
    filterRegionOptions: regionOptions,
    filterProvinceOptions: provinceOptions,
    filterCityOptions: cityOptions,
    filterRegionIndex: Math.max(0, regionOptions.indexOf(draft.region || '不限')),
    filterProvinceIndex: Math.max(0, provinceOptions.indexOf(draft.province || '不限')),
    filterCityIndex: Math.max(0, cityOptions.indexOf(draft.city || '不限')),
    filterTypeIndex: typeIndex,
    filterStatusIndex: statusIndex
  }
}

Page({
  data: {
    role: null,
    areas: [],
    keyword: '',
    query: emptyQuery(),
    filterDraft: emptyQuery(),
    showFilter: false,
    hasActiveFilter: false,
    activeFilterCount: 0,
    filterTypeLabels: ['不限'].concat(api.INSURANCE_TYPES.map(item => item.name)),
    filterStatusLabels: ['不限', '暂存', '已提交案件'],
    filterRegionOptions: ['不限'],
    filterProvinceOptions: ['不限'],
    filterCityOptions: ['不限'],
    filterRegionIndex: 0,
    filterProvinceIndex: 0,
    filterCityIndex: 0,
    filterTypeIndex: 0,
    filterStatusIndex: 0,
    rows: [],
    total: 0,
    page: 1,
    size: 10,
    hasMore: false,
    loading: false
  },

  onLoad () {
    this.loadSerial = 0
    this.initialized = false
    this.initPage()
  },

  onShow () {
    if (this.initialized) {
      this.loadPage(1, false)
    }
  },

  async initPage () {
    try {
      const res = await api.init()
      const data = res || {}
      const role = Number(data.role)
      const areas = Array.isArray(data.areas) ? data.areas : []
      this.setData({ role: role, areas: areas })
      this.initialized = true
      await this.loadPage(1, false)
    } catch (error) {
      this.showError(error, '初始化失败')
    }
  },

  showError (error, fallback) {
    wx.showToast({
      title: (error && error.message) || fallback || '操作失败',
      icon: 'none',
      duration: 2500
    })
  },

  loadPage (page, append) {
    const serial = ++this.loadSerial
    this.setData({ loading: true })
    const params = buildListParams(this.data.query, page, this.data.size)
    return api.list(params).then(res => {
      if (serial !== this.loadSerial) return
      const data = res || {}
      const incoming = normalizeRows(data.rows)
      const rows = append ? this.data.rows.concat(incoming) : incoming
      const total = Number(data.total) || 0
      this.setData({
        rows: rows,
        total: total,
        page: page,
        hasMore: rows.length < total,
        loading: false
      })
    }).catch(error => {
      if (serial !== this.loadSerial) return
      this.setData({ loading: false })
      this.showError(error, '加载工单失败')
    })
  },

  onPullDownRefresh () {
    if (!this.initialized) {
      this.initPage().then(() => wx.stopPullDownRefresh())
      return
    }
    this.loadPage(1, false).then(() => wx.stopPullDownRefresh())
  },

  onReachBottom () {
    if (this.data.loading || !this.data.hasMore) return
    this.loadPage(this.data.page + 1, true)
  },

  onKeywordInput (event) {
    this.setData({ keyword: event.detail.value })
  },

  onKeywordSearch () {
    const current = this.data.keyword || ''
    const query = Object.assign(emptyQuery(), this.data.query, { order_no: current.trim() })
    this.applyQuery(query)
  },

  applyQuery (query) {
    const clean = Object.assign(emptyQuery(), query)
    const activeCount = countActiveQuery(clean)
    this.setData({
      query: clean,
      keyword: clean.order_no || '',
      hasActiveFilter: activeCount > 0,
      activeFilterCount: activeCount
    })
    this.loadPage(1, false)
  },

  resetAll () {
    const blank = emptyQuery()
    this.setData({
      query: blank,
      filterDraft: emptyQuery(),
      keyword: '',
      showFilter: false,
      hasActiveFilter: false,
      activeFilterCount: 0
    })
    this.loadPage(1, false)
  },

  openFilter () {
    const draft = Object.assign(emptyQuery(), this.data.query)
    draft.order_no = (this.data.keyword || '').trim()
    this.setData(Object.assign({
      showFilter: true,
      filterDraft: draft
    }, buildFilterUi(this.data.areas, draft)))
  },

  closeFilter () {
    this.setData({ showFilter: false })
  },

  noop () {},

  resetFilterDraft () {
    const draft = emptyQuery()
    this.setData(Object.assign({
      filterDraft: draft
    }, buildFilterUi(this.data.areas, draft)))
  },

  applyFilters () {
    const raw = this.data.filterDraft || emptyQuery()
    const query = Object.assign(emptyQuery(), raw, {
      order_no: String(raw.order_no || '').trim(),
      report_no: String(raw.report_no || '').trim(),
      policy_no: String(raw.policy_no || '').trim(),
      insured_name: String(raw.insured_name || '').trim()
    })
    if (query.report_time_from && query.report_time_to && query.report_time_from > query.report_time_to) {
      wx.showToast({ title: '报案开始日期不能晚于结束日期', icon: 'none' })
      return
    }
    if (query.accident_time_from && query.accident_time_to && query.accident_time_from > query.accident_time_to) {
      wx.showToast({ title: '出险开始日期不能晚于结束日期', icon: 'none' })
      return
    }
    this.setData({ showFilter: false })
    this.applyQuery(query)
  },

  onFilterInput (event) {
    const field = event.currentTarget.dataset.field
    this.setData({ ['filterDraft.' + field]: event.detail.value })
  },

  onFilterDateChange (event) {
    const field = event.currentTarget.dataset.field
    this.setData({ ['filterDraft.' + field]: event.detail.value })
  },

  clearFilterDate (event) {
    const field = event.currentTarget.dataset.field
    this.setData({ ['filterDraft.' + field]: '' })
  },

  clearFilterRange (event) {
    const from = event.currentTarget.dataset.from
    const to = event.currentTarget.dataset.to
    const update = {}
    update['filterDraft.' + from] = ''
    update['filterDraft.' + to] = ''
    this.setData(update)
  },

  onFilterTypeChange (event) {
    const index = Number(event.detail.value)
    const draft = Object.assign({}, this.data.filterDraft, {
      insurance_type: index === 0 ? '' : api.INSURANCE_TYPES[index - 1].value
    })
    this.setData(Object.assign({ filterDraft: draft }, buildFilterUi(this.data.areas, draft)))
  },

  onFilterStatusChange (event) {
    const index = Number(event.detail.value)
    const values = ['', '0', '1']
    const draft = Object.assign({}, this.data.filterDraft, { status: values[index] || '' })
    this.setData(Object.assign({ filterDraft: draft }, buildFilterUi(this.data.areas, draft)))
  },

  onFilterRegionChange (event) {
    const index = Number(event.detail.value)
    const region = index === 0 ? '' : this.data.filterRegionOptions[index]
    const draft = Object.assign({}, this.data.filterDraft, {
      region: region || '',
      province: '',
      city: ''
    })
    this.setData(Object.assign({ filterDraft: draft }, buildFilterUi(this.data.areas, draft)))
  },

  onFilterProvinceChange (event) {
    const index = Number(event.detail.value)
    const province = index === 0 ? '' : this.data.filterProvinceOptions[index]
    const draft = Object.assign({}, this.data.filterDraft, {
      province: province || '',
      city: ''
    })
    this.setData(Object.assign({ filterDraft: draft }, buildFilterUi(this.data.areas, draft)))
  },

  onFilterCityChange (event) {
    const index = Number(event.detail.value)
    const city = index === 0 ? '' : this.data.filterCityOptions[index]
    const draft = Object.assign({}, this.data.filterDraft, { city: city || '' })
    this.setData(Object.assign({ filterDraft: draft }, buildFilterUi(this.data.areas, draft)))
  },

  createNew () {
    if (this.data.role !== 37) return
    wx.navigateTo({ url: '../wyreport-form/wyreport-form' })
  },

  openDetail (event) {
    const id = event.currentTarget.dataset.id
    if (id === undefined || id === null || id === '') return
    wx.navigateTo({
      url: '../wyreport-form/wyreport-form?id=' + encodeURIComponent(id)
    })
  },

  onCopyRow (event) {
    const index = Number(event.currentTarget.dataset.index)
    const row = this.data.rows[index]
    if (!row || !row._submitted) return
    wx.setClipboardData({
      data: api.buildCopyText(row),
      success: () => {
        wx.showToast({ title: '案件信息已复制', icon: 'success', duration: 1500 })
      }
    })
  }
})
