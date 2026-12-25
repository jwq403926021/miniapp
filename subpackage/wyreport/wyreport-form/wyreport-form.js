const api = require('../wyreport-api')

const REQUIRED_KEYS = [
  'insurance_type',
  'region',
  'province',
  'city',
  'policy_id',
  'accident_time',
  'report_time',
  'accident_address',
  'accident_type',
  'accident_description',
  'reporter',
  'reporter_phone'
]

const TRIMMED_KEYS = ['accident_description', 'reporter', 'reporter_phone']

const ACCIDENT_OPTIONS = [
  { label: '人伤', value: '人伤', children: [{ label: '人伤', value: '人伤' }] },
  {
    label: '我司财产',
    value: '我司财产',
    children: ['玻璃破损', '管道损坏', '电梯', '其他设施设备损坏'].map(value => ({ label: value, value }))
  },
  {
    label: '商户财产',
    value: '商户财产',
    children: ['装修损失', '货品损失', '其他损失'].map(value => ({ label: value, value }))
  },
  {
    label: '顾客财产',
    value: '顾客财产',
    children: ['车辆', '其他财产损失'].map(value => ({ label: value, value }))
  }
]

const ACCIDENT_PARENT_LABELS = ACCIDENT_OPTIONS.map(item => item.label)

let mediaSeed = 0

function nextMediaKey (prefix) {
  mediaSeed += 1
  return prefix + '_' + Date.now() + '_' + mediaSeed
}

function blankForm () {
  return {
    id: '',
    insurance_type: null,
    region: '',
    province: '',
    city: '',
    policy_id: null,
    insured_name: '',
    insurance_company: '',
    policy_no: '',
    accident_address: '',
    accident_type: '',
    accident_description: '',
    reporter: '',
    reporter_phone: '',
    report_time: '',
    accident_time: '',
    order_no: '',
    report_no: '',
    status: null,
    attachments: '',
    case_progress: '',
    filing_amount: ''
  }
}

function numberOrNull (value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return isNaN(number) ? null : number
}

function amountText (value) {
  return value === null || value === undefined ? '' : String(value)
}

function buildAccidentPicker (value) {
  const parts = String(value || '').split(' / ')
  let parentIndex = ACCIDENT_OPTIONS.findIndex(item => item.value === parts[0])
  if (parentIndex < 0) parentIndex = 0
  const children = ACCIDENT_OPTIONS[parentIndex].children
  let childIndex = children.findIndex(item => item.value === parts[1])
  if (childIndex < 0) childIndex = 0
  return {
    accidentPickerColumns: [ACCIDENT_PARENT_LABELS, children.map(item => item.label)],
    accidentPickerIndex: [parentIndex, childIndex],
    accidentTypeLabel: value || ''
  }
}

function normalizeForm (raw) {
  raw = raw || {}
  let attachments = raw.attachments
  if (Array.isArray(attachments)) attachments = attachments.join(',')
  if (attachments === null || attachments === undefined) attachments = ''
  return {
    id: raw.id === null || raw.id === undefined ? '' : raw.id,
    insurance_type: numberOrNull(raw.insurance_type),
    region: raw.region || '',
    province: raw.province || '',
    city: raw.city || '',
    policy_id: raw.policy_id === null || raw.policy_id === undefined ? null : raw.policy_id,
    insured_name: raw.insured_name || '',
    insurance_company: raw.insurance_company || '',
    policy_no: raw.policy_no || '',
    accident_address: raw.accident_address || '',
    accident_type: raw.accident_type || '',
    accident_description: raw.accident_description || '',
    reporter: raw.reporter || '',
    reporter_phone: raw.reporter_phone || '',
    report_time: raw.report_time || '',
    accident_time: raw.accident_time || '',
    order_no: raw.order_no || '',
    report_no: raw.report_no || '',
    status: raw.status === null || raw.status === undefined || raw.status === '' ? null : raw.status,
    attachments: String(attachments),
    case_progress: raw.case_progress || '',
    filing_amount: raw.filing_amount === null || raw.filing_amount === undefined ? '' : raw.filing_amount
  }
}

function uniqueValues (values) {
  const result = []
  values.forEach(value => {
    if (value && result.indexOf(value) < 0) result.push(value)
  })
  return result
}

function buildFormUi (form, areas) {
  const typeNames = api.INSURANCE_TYPES.map(item => item.name)
  const typeIndex = api.INSURANCE_TYPES.findIndex(item => String(item.value) === String(form.insurance_type))
  const regionOptions = uniqueValues((areas || []).map(item => item.region))
  if (form.region && regionOptions.indexOf(form.region) < 0) regionOptions.push(form.region)

  let provinceOptions = []
  if (form.region) {
    provinceOptions = uniqueValues((areas || [])
      .filter(item => item.region === form.region)
      .map(item => item.province))
    if (form.province && provinceOptions.indexOf(form.province) < 0) provinceOptions.push(form.province)
  }

  let cityOptions = []
  if (form.region && form.province) {
    cityOptions = uniqueValues((areas || [])
      .filter(item => item.region === form.region && item.province === form.province)
      .map(item => item.city))
    if (form.city && cityOptions.indexOf(form.city) < 0) cityOptions.push(form.city)
  }

  return {
    typeOptions: typeNames,
    typeIndex: typeIndex >= 0 ? typeIndex : 0,
    typeLabel: typeIndex >= 0 ? typeNames[typeIndex] : '',
    regionOptions: regionOptions,
    provinceOptions: provinceOptions,
    cityOptions: cityOptions,
    regionIndex: Math.max(0, regionOptions.indexOf(form.region)),
    provinceIndex: Math.max(0, provinceOptions.indexOf(form.province)),
    cityIndex: Math.max(0, cityOptions.indexOf(form.city))
  }
}

function countMedia (media, kind) {
  return media.filter(item => item.kind === kind).length
}

function trimmedValue (key, value) {
  if (TRIMMED_KEYS.indexOf(key) >= 0 && typeof value === 'string') return value.trim()
  return value
}

function buildSaveFields (form, media) {
  const fields = {}
  REQUIRED_KEYS.concat(['id']).forEach(key => {
    const value = trimmedValue(key, form[key])
    if (value) fields[key] = value
  })
  fields.keep = media.filter(item => !item.file).map(item => item.name).join(',')
  return fields
}

function fileNameFromPath (path, prefix, fallbackExt, seed) {
  const clean = String(path || '').split('?')[0]
  const segments = clean.split(/[\\/]/)
  const name = segments[segments.length - 1] || ''
  if (name && /\.[a-zA-Z0-9]{2,5}$/.test(name)) return name
  return prefix + '_' + Date.now() + '_' + seed + '.' + fallbackExt
}

Page({
  data: {
    role: null,
    areas: [],
    editable: false,
    busy: false,
    savingAction: '',
    pageTitle: '吾悦工单',
    hasStatus: false,
    submitted: false,
    statusText: '',
    form: blankForm(),
    typeOptions: api.INSURANCE_TYPES.map(item => item.name),
    typeIndex: 0,
    typeLabel: '',
    regionOptions: [],
    provinceOptions: [],
    cityOptions: [],
    regionIndex: 0,
    provinceIndex: 0,
    cityIndex: 0,
    reportDate: '',
    reportClock: '',
    accidentDate: '',
    accidentClock: '',
    policies: [],
    policiesLoading: false,
    policyIndex: 0,
    matchPlaceholder: '请先选择险种、地区和出险时间',
    media: [],
    imageCount: 0,
    videoCount: 0,
    accidentPickerColumns: [ACCIDENT_PARENT_LABELS, ACCIDENT_OPTIONS[0].children.map(item => item.label)],
    accidentPickerIndex: [0, 0],
    accidentTypeLabel: '',
    progressDraft: '',
    progressChanged: false,
    amountDraft: '',
    amountChanged: false,
    savingProgress: false
  },

  onLoad (options) {
    options = options || {}
    this._alive = true
    this._matchSerial = 0
    this._mediaLoaders = {}
    this.routeId = ''
    if (options.id) {
      try {
        this.routeId = decodeURIComponent(options.id)
      } catch (e) {
        this.routeId = options.id
      }
    }
    this.isNew = !this.routeId
    this.loadPageData()
  },

  onUnload () {
    this._alive = false
    this._matchSerial += 1
  },

  showError (error, fallback) {
    wx.showToast({
      title: (error && error.message) || fallback || '操作失败',
      icon: 'none',
      duration: 2500
    })
  },

  async loadPageData () {
    wx.showLoading({ title: '加载中', mask: true })
    try {
      const res = await api.init()
      const initData = res || {}
      this.role = Number(initData.role)
      const areas = Array.isArray(initData.areas) ? initData.areas : []
      this.setData({ role: this.role, areas: areas })

      if (this.isNew) {
        if (this.role !== 37) {
          wx.hideLoading()
          this.showError(new Error('仅吾悦人员可以新建工单'), '仅吾悦人员可以新建工单')
          setTimeout(() => this.goBackToList(), 900)
          return
        }
        const now = api.formatNow(new Date())
        const form = normalizeForm({
          id: initData.id,
          reporter: initData.name || '',
          reporter_phone: initData.phone || '',
          report_time: now,
          accident_time: now,
          status: null
        })
        this.applyForm(form, { editable: true, title: '新建吾悦工单', resetPolicies: true })
      } else {
        await this.loadDetail(this.routeId)
      }
      wx.hideLoading()
    } catch (error) {
      wx.hideLoading()
      if (this._alive) this.showError(error, '加载失败')
    }
  },

  applyForm (form, options) {
    options = options || {}
    const ui = buildFormUi(form, this.data.areas)
    const accidentUi = buildAccidentPicker(form.accident_type)
    const hasStatus = form.status !== null && form.status !== undefined && form.status !== ''
    const submitted = hasStatus && Boolean(Number(form.status))
    const reportParts = api.splitDateTime(form.report_time)
    const accidentParts = api.splitDateTime(form.accident_time)
    const media = this.buildMediaFromAttachments(form.attachments)
    const title = options.title || '吾悦工单'
    const data = Object.assign({}, ui, accidentUi, {
      form: form,
      editable: Boolean(options.editable),
      submitted: submitted,
      hasStatus: hasStatus,
      statusText: hasStatus ? (submitted ? '已提交案件' : '暂存') : '',
      pageTitle: title,
      reportDate: reportParts.date,
      reportClock: reportParts.clock,
      accidentDate: accidentParts.date,
      accidentClock: accidentParts.clock,
      media: media,
      imageCount: countMedia(media, 'images'),
      videoCount: countMedia(media, 'videos'),
      progressDraft: form.case_progress || '',
      progressChanged: false,
      amountDraft: amountText(form.filing_amount),
      amountChanged: false,
      savingProgress: false
    })
    if (options.resetPolicies !== false) {
      data.policies = []
      data.policiesLoading = false
      data.policyIndex = 0
      data.matchPlaceholder = '请先选择险种、地区和出险时间'
    }
    this._mediaLoaders = {}
    this.setData(data)
    wx.setNavigationBarTitle({ title: title })
  },

  async loadDetail (id) {
    const res = await api.info(id)
    const raw = res.data || {}
    const form = normalizeForm(raw)
    const editable = this.role === 37 && String(raw.status) === '0'
    this.applyForm(form, {
      editable: editable,
      title: editable ? '编辑暂存' : '吾悦工单详情',
      resetPolicies: true
    })
    if (editable) this.matchPolicies(false)
    this.preloadExistingImages()
  },

  onFieldInput (event) {
    const field = event.currentTarget.dataset.field
    this.setData({ ['form.' + field]: event.detail.value })
  },

  setDateTime (field, value) {
    const parts = api.splitDateTime(value)
    if (field === 'report_time') {
      this.setData({ 'form.report_time': value, reportDate: parts.date, reportClock: parts.clock })
    } else {
      this.setData({ 'form.accident_time': value, accidentDate: parts.date, accidentClock: parts.clock })
    }
  },

  onReportDateChange (event) {
    if (!this.data.editable || this.data.busy) return
    this.setDateTime('report_time', api.mergeDatePart(this.data.form.report_time, event.detail.value))
  },

  onReportTimeChange (event) {
    if (!this.data.editable || this.data.busy) return
    this.setDateTime('report_time', api.mergeTimePart(this.data.form.report_time, event.detail.value))
  },

  onAccidentDateChange (event) {
    if (!this.data.editable || this.data.busy) return
    const oldValue = this.data.form.accident_time || ''
    const newValue = api.mergeDatePart(oldValue, event.detail.value)
    const yearChanged = oldValue.slice(0, 4) !== event.detail.value.slice(0, 4)
    this.setDateTime('accident_time', newValue)
    if (yearChanged) this.matchPolicies(true)
  },

  onAccidentTimeChange (event) {
    if (!this.data.editable || this.data.busy) return
    this.setDateTime('accident_time', api.mergeTimePart(this.data.form.accident_time, event.detail.value))
  },

  onTypeChange (event) {
    if (!this.data.editable || this.data.busy) return
    const index = Number(event.detail.value)
    const type = api.INSURANCE_TYPES[index]
    if (!type) return
    const form = Object.assign({}, this.data.form, { insurance_type: type.value })
    this.setData({ form: form, typeIndex: index, typeLabel: type.name })
    this.matchPolicies(true)
  },

  onRegionChange (event) {
    if (!this.data.editable || this.data.busy) return
    const region = this.data.regionOptions[Number(event.detail.value)]
    if (!region) return
    const form = Object.assign({}, this.data.form, { region: region, province: '', city: '' })
    this.setData(Object.assign({ form: form }, buildFormUi(form, this.data.areas)))
    this.matchPolicies(true)
  },

  onProvinceChange (event) {
    if (!this.data.editable || this.data.busy || !this.data.form.region) return
    const province = this.data.provinceOptions[Number(event.detail.value)]
    if (!province) return
    const form = Object.assign({}, this.data.form, { province: province, city: '' })
    this.setData(Object.assign({ form: form }, buildFormUi(form, this.data.areas)))
    this.matchPolicies(true)
  },

  onCityChange (event) {
    if (!this.data.editable || this.data.busy || !this.data.form.province) return
    const city = this.data.cityOptions[Number(event.detail.value)]
    if (!city) return
    const form = Object.assign({}, this.data.form, { city: city })
    this.setData(Object.assign({ form: form }, buildFormUi(form, this.data.areas)))
    this.matchPolicies(true)
  },

  onAccidentColumnChange (event) {
    if (!this.data.editable || this.data.busy) return
    const column = Number(event.detail.column)
    const index = Number(event.detail.value)
    if (column === 0) {
      const parent = ACCIDENT_OPTIONS[index]
      if (!parent) return
      this.setData({
        accidentPickerColumns: [ACCIDENT_PARENT_LABELS, parent.children.map(item => item.label)],
        accidentPickerIndex: [index, 0]
      })
      return
    }
    const pickerIndex = this.data.accidentPickerIndex.slice()
    pickerIndex[1] = index
    this.setData({ accidentPickerIndex: pickerIndex })
  },

  onAccidentTypeChange (event) {
    if (!this.data.editable || this.data.busy) return
    const indexes = event.detail.value || []
    const parent = ACCIDENT_OPTIONS[Number(indexes[0])]
    if (!parent) return
    const child = parent.children[Number(indexes[1])] || parent.children[0]
    const value = parent.value + ' / ' + child.value
    const form = Object.assign({}, this.data.form, { accident_type: value })
    this.setData(Object.assign({ form: form }, buildAccidentPicker(value)))
  },

  onAccidentPickerCancel () {
    this.setData(buildAccidentPicker(this.data.form.accident_type))
  },

  matchPolicies (reset) {
    const serial = ++this._matchSerial
    let form = this.data.form
    if (reset) {
      form = Object.assign({}, form, {
        policy_id: null,
        insured_name: '',
        insurance_company: '',
        policy_no: '',
        accident_address: ''
      })
      this.setData({ form: form, policies: [], policyIndex: 0 })
    }

    const region = form.region
    const province = form.province
    const city = form.city
    const type = form.insurance_type
    const year = form.accident_time ? String(form.accident_time).slice(0, 4) : ''
    if (!region || !province || !city || !type || !year) {
      this.setData({
        policies: [],
        policiesLoading: false,
        policyIndex: 0,
        matchPlaceholder: '请先选择险种、地区和出险时间'
      })
      return
    }

    this.setData({ policiesLoading: true, matchPlaceholder: '匹配中…' })
    api.match({ region: region, province: province, city: city, type: Number(type), year: year }).then(res => {
      if (!this._alive || serial !== this._matchSerial) return
      const rows = res && Array.isArray(res.rows) ? res.rows : []
      let policyIndex = 0
      const policyId = this.data.form.policy_id
      if (policyId !== null && policyId !== undefined) {
        for (let i = 0; i < rows.length; i++) {
          if (String(rows[i].id) === String(policyId)) {
            policyIndex = i
            break
          }
        }
      }
      this.setData({
        policies: rows,
        policiesLoading: false,
        policyIndex: policyIndex,
        matchPlaceholder: rows.length ? '请选择被保险人' : '当前条件未匹配到保单'
      })
      if (!rows.length) {
        wx.showToast({
          title: '当前险种、地区和出险年份未匹配到保单',
          icon: 'none',
          duration: 2200
        })
      }
    }).catch(error => {
      if (!this._alive || serial !== this._matchSerial) return
      this.setData({
        policies: [],
        policiesLoading: false,
        policyIndex: 0,
        matchPlaceholder: '保单匹配失败，请稍后重试'
      })
      this.showError(error, '保单匹配失败')
    })
  },

  onPolicyChange (event) {
    if (!this.data.editable || this.data.busy) return
    const index = Number(event.detail.value)
    const policy = this.data.policies[index]
    if (!policy) return
    this.setData({
      policyIndex: index,
      'form.policy_id': policy.id,
      'form.insured_name': policy.insured_name || '',
      'form.insurance_company': policy.insurance_company || '',
      'form.policy_no': policy.policy_no || '',
      'form.accident_address': policy.address || ''
    })
  },

  buildMediaFromAttachments (attachments) {
    const names = Array.isArray(attachments)
      ? attachments
      : String(attachments || '').split(',')
    return names.filter(name => name !== null && name !== undefined && String(name) !== '').map((name, index) => ({
      key: nextMediaKey('old'),
      name: String(name),
      index: index,
      kind: api.isVideoName(name) ? 'videos' : 'images',
      file: false,
      path: '',
      thumb: '',
      loading: false,
      loadFailed: false
    }))
  },

  updateMedia (media) {
    this.setData({
      media: media,
      imageCount: countMedia(media, 'images'),
      videoCount: countMedia(media, 'videos')
    })
  },

  chooseImages () {
    if (!this.data.editable || this.data.busy) return
    wx.chooseMedia({
      count: 9,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: res => {
        const tempFiles = res.tempFiles || []
        const added = []
        tempFiles.forEach((file, index) => {
          const path = file.tempFilePath || file.path || ''
          if (!path) return
          added.push({
            key: nextMediaKey('new'),
            name: fileNameFromPath(path, '图片', 'jpg', index),
            index: null,
            kind: 'images',
            file: true,
            path: path,
            thumb: '',
            loading: false,
            loadFailed: false
          })
        })
        if (added.length) this.updateMedia(this.data.media.concat(added))
      },
      fail: err => {
        const message = (err && err.errMsg) || ''
        if (message.indexOf('cancel') < 0) this.showError(new Error('选择照片失败'), '选择照片失败')
      }
    })
  },

  chooseVideo () {
    if (!this.data.editable || this.data.busy) return
    wx.chooseVideo({
      sourceType: ['album', 'camera'],
      maxDuration: 60,
      camera: 'back',
      compressed: true,
      success: res => {
        const path = res.tempFilePath || ''
        if (!path) return
        const item = {
          key: nextMediaKey('new'),
          name: fileNameFromPath(path, '视频', 'mp4', 0),
          index: null,
          kind: 'videos',
          file: true,
          path: path,
          thumb: res.thumbTempFilePath || '',
          loading: false,
          loadFailed: false
        }
        this.updateMedia(this.data.media.concat([item]))
      },
      fail: err => {
        const message = (err && err.errMsg) || ''
        if (message.indexOf('cancel') < 0) this.showError(new Error('选择视频失败'), '选择视频失败')
      }
    })
  },

  ensureMediaPath (key, silent) {
    const item = this.data.media.find(entry => entry.key === key)
    if (!item) return Promise.reject(new Error('附件不存在'))
    if (item.path) return Promise.resolve(item.path)
    if (this._mediaLoaders[key]) return this._mediaLoaders[key]
    if (item.index === null || item.index === undefined) return Promise.reject(new Error('附件不可用'))

    this.updateMedia(this.data.media.map(entry => {
      return entry.key === key ? Object.assign({}, entry, { loading: true, loadFailed: false }) : entry
    }))

    const loader = api.downloadMedia(this.data.form.id, { index: item.index }).then(path => {
      delete this._mediaLoaders[key]
      const current = this.data.media.find(entry => entry.key === key)
      if (current) {
        this.updateMedia(this.data.media.map(entry => {
          return entry.key === key ? Object.assign({}, entry, { path: path, loading: false, loadFailed: false }) : entry
        }))
      }
      return path
    }).catch(error => {
      delete this._mediaLoaders[key]
      const current = this.data.media.find(entry => entry.key === key)
      if (current) {
        this.updateMedia(this.data.media.map(entry => {
          return entry.key === key ? Object.assign({}, entry, { loading: false, loadFailed: true }) : entry
        }))
      }
      if (!silent) this.showError(error, '附件加载失败')
      throw error
    })
    this._mediaLoaders[key] = loader
    return loader
  },

  preloadExistingImages () {
    this.data.media.filter(item => item.kind === 'images' && !item.file && !item.path).forEach(item => {
      this.ensureMediaPath(item.key, true).catch(() => {})
    })
  },

  previewAttachment (event) {
    const key = event.currentTarget.dataset.key
    this.ensureMediaPath(key, false).then(path => {
      const item = this.data.media.find(entry => entry.key === key)
      if (!item) return
      if (item.kind === 'videos') {
        wx.previewMedia({
          sources: [{ url: path, type: 'video' }],
          fail: () => {
            this.showError(new Error('视频预览失败'), '视频预览失败')
          }
        })
      } else {
        wx.previewImage({ current: path, urls: [path] })
      }
    }).catch(() => {})
  },

  onAlbumFail (err) {
    const message = (err && err.errMsg) || ''
    if (message.indexOf('auth') >= 0 || message.indexOf('deny') >= 0) {
      wx.showModal({
        title: '需要相册权限',
        content: '请在小程序设置中允许保存到相册。',
        confirmText: '去设置',
        success: res => {
          if (res.confirm) wx.openSetting({})
        }
      })
      return
    }
    if (message.indexOf('cancel') < 0) this.showError(new Error('保存失败'), '保存失败')
  },

  saveAttachment (event) {
    const key = event.currentTarget.dataset.key
    this.ensureMediaPath(key, false).then(path => {
      const item = this.data.media.find(entry => entry.key === key)
      if (!item) return
      if (item.kind === 'videos') {
        wx.saveVideoToPhotosAlbum({
          filePath: path,
          success: () => wx.showToast({ title: '已保存到相册', icon: 'success' }),
          fail: err => this.onAlbumFail(err)
        })
      } else {
        wx.saveImageToPhotosAlbum({
          filePath: path,
          success: () => wx.showToast({ title: '已保存到相册', icon: 'success' }),
          fail: err => this.onAlbumFail(err)
        })
      }
    }).catch(() => {})
  },

  removeAttachment (event) {
    if (!this.data.editable || this.data.busy) return
    const key = event.currentTarget.dataset.key
    if (!this.data.media.some(item => item.key === key)) return
    wx.showModal({
      title: '提示',
      content: '确定要移除该附件吗？',
      success: res => {
        if (!res.confirm) return
        delete this._mediaLoaders[key]
        this.updateMedia(this.data.media.filter(item => item.key !== key))
      }
    })
  },

  onProgressInput (event) {
    if (this.data.role !== 38 || !this.data.submitted || this.data.savingProgress) return
    const value = event.detail.value || ''
    this.setData({
      progressDraft: value,
      progressChanged: value.trim() !== (this.data.form.case_progress || '')
    })
  },

  onAmountInput (event) {
    if (this.data.role !== 38 || !this.data.submitted || this.data.savingProgress) return
    const value = String(event.detail.value || '').trim()
    this.setData({
      amountDraft: value,
      amountChanged: value !== amountText(this.data.form.filing_amount)
    })
  },

  async onSaveProgress () {
    if (this.data.savingProgress || this.data.role !== 38 || !this.data.submitted) return
    const value = String(this.data.progressDraft || '').trim()
    const current = this.data.form.case_progress || ''
    const amount = String(this.data.amountDraft || '').trim()
    const savedAmount = amountText(this.data.form.filing_amount)
    if (value === current && amount === savedAmount) {
      this.setData({ progressDraft: current, amountDraft: savedAmount, progressChanged: false, amountChanged: false })
      return
    }
    if (amount && !/^[0-9]{1,13}([.][0-9]{1,2})?$/.test(amount)) {
      wx.showToast({
        title: '立案金额须为非负数，整数最多13位，小数最多2位',
        icon: 'none',
        duration: 2500
      })
      return
    }
    this.setData({ savingProgress: true })
    try {
      const res = await api.saveProgress(this.data.form.id, value, amount)
      const savedProgress = res && res.case_progress !== undefined && res.case_progress !== null
        ? String(res.case_progress)
        : value
      const savedFilingAmount = res && res.filing_amount !== undefined ? res.filing_amount : amount
      const nextAmount = amountText(savedFilingAmount)
      this.setData({
        progressDraft: savedProgress,
        progressChanged: false,
        amountDraft: nextAmount,
        amountChanged: false,
        savingProgress: false,
        'form.case_progress': savedProgress,
        'form.filing_amount': savedFilingAmount
      })
      wx.showToast({ title: '案件进展及立案金额已保存', icon: 'success', duration: 1600 })
    } catch (error) {
      this.setData({ savingProgress: false })
      this.showError(error, '更新案件进展失败')
    }
  },

  async save (submit) {
    if (this.data.busy || !this.data.editable) return
    if (submit) {
      const missing = REQUIRED_KEYS.some(key => !trimmedValue(key, this.data.form[key]))
      if (missing) {
        wx.showToast({
          title: '请填写全部必填项并选择被保险人',
          icon: 'none',
          duration: 2500
        })
        return
      }
    }

    const fields = buildSaveFields(this.data.form, this.data.media)
    const files = this.data.media.filter(item => item.file).map(item => ({ path: item.path, name: item.name }))
    this.setData({ busy: true, savingAction: submit ? 'submit' : 'draft' })
    let leavingAfterDraft = false
    try {
      const res = await api.saveCase(submit ? 'submit' : 'draft', fields, files)
      const saved = res.data || {}
      if (submit) {
        const id = saved.id !== undefined && saved.id !== null && saved.id !== '' ? saved.id : this.data.form.id
        const latest = Object.assign({}, this.data.form, saved)
        latest.id = id
        latest.status = 1
        try {
          const detail = await api.info(id)
          if (detail.data) Object.assign(latest, detail.data)
        } catch (e) {}
        latest.status = 1
        this.applyForm(normalizeForm(latest), {
          editable: false,
          title: '吾悦工单详情',
          resetPolicies: true
        })
        wx.showToast({ title: '已提交案件', icon: 'success', duration: 1600 })
        this.preloadExistingImages()
      } else {
        leavingAfterDraft = true
        wx.showToast({ title: '已暂存', icon: 'success', duration: 1200 })
        setTimeout(() => this.goBackToList(), 600)
      }
    } catch (error) {
      this.showError(error, submit ? '提交案件失败' : '暂存失败')
    } finally {
      if (!leavingAfterDraft && this._alive) {
        this.setData({ busy: false, savingAction: '' })
      }
    }
  },

  onSaveDraft () {
    this.save(false)
  },

  onSubmit () {
    this.save(true)
  },

  onCopy () {
    if (!this.data.submitted) return
    wx.setClipboardData({
      data: api.buildCopyText(this.data.form),
      success: () => {
        wx.showToast({ title: '案件信息已复制', icon: 'success', duration: 1500 })
      }
    })
  },

  goBackToList () {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 })
    } else {
      wx.redirectTo({ url: '../wyreport-list/wyreport-list' })
    }
  }
})
