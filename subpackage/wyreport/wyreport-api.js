/**
 * 吾悦保险报案小程序接口。
 *
 * PC 端的接口前缀是 /sys/wuyuereport，小程序端统一使用
 * /app/wuyuereport。除导入保单外，两边使用同一套资源名称和字段。
 */
const constants = require('../../utils/constants')

const API_PREFIX = '/app/wuyuereport'

const INSURANCE_TYPES = [
  { value: 1, name: '财产一切险' },
  { value: 2, name: '财产一切险（玻璃）' },
  { value: 3, name: '公众责任险' },
  { value: 4, name: '机损险' }
]

const COPY_FIELDS = [
  { key: 'insurance_company', label: '保险公司' },
  { key: 'policy_no', label: '保单号' },
  { key: 'report_no', label: '报案号' },
  { key: 'report_time', label: '报案时间', date: true },
  { key: 'accident_time', label: '出险时间', date: true },
  { key: 'insured_name', label: '被保险人' },
  { key: 'accident_address', label: '出险地点' },
  { key: 'accident_type', label: '出险类型', optional: true },
  { key: 'accident_description', label: '事件经过' },
  { key: 'reporter', label: '报案人' },
  { key: 'reporter_phone', label: '电话' }
]

function cleanParams (params) {
  const result = {}
  Object.keys(params || {}).forEach(key => {
    const value = params[key]
    if (value !== undefined && value !== null && value !== '') {
      result[key] = value
    }
  })
  return result
}

function parseBody (data) {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data)
    } catch (e) {
      return {}
    }
  }
  return data || {}
}

function responseError (body, fallback) {
  return new Error((body && body.msg) || fallback || '操作失败')
}

function request (path, method, data) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: constants.domain + API_PREFIX + path,
      method: method || 'GET',
      data: cleanParams(data || {}),
      header: {
        token: wx.getStorageSync('token') || ''
      },
      timeout: 30000,
      success: res => {
        const body = parseBody(res.data)
        if (res.statusCode >= 200 && res.statusCode < 300 && body.code == 0) {
          resolve(body)
          return
        }
        reject(responseError(body, '请求失败（HTTP ' + res.statusCode + '）'))
      },
      fail: err => {
        reject(new Error((err && err.errMsg) || '网络异常，请稍后重试'))
      }
    })
  })
}

function init () {
  return request('/init', 'GET')
}

function list (params) {
  return request('/list', 'GET', params)
}

function match (params) {
  return request('/match', 'GET', params)
}

function info (id) {
  return request('/info/' + encodeURIComponent(id), 'GET')
}

function buildMultipartBody (fields, boundary) {
  const parts = []
  Object.keys(fields).forEach(key => {
    parts.push(
      '--' + boundary + '\r\n' +
      'Content-Disposition: form-data; name="' + key + '"\r\n\r\n' +
      fields[key] + '\r\n'
    )
  })
  parts.push('--' + boundary + '--\r\n')
  return parts.join('')
}

/**
 * 暂存或提交案件。
 *
 * 与 PC 端保持一致，使用 multipart/form-data：普通字段放在 formData，
 * 新附件以 files 字段上传。没有新附件时也发送 multipart 请求，保证
 * 后端可以使用同一个接口方法接收“仅修改文字/保留旧附件”的保存请求。
 */
function saveCase (action, fields, files) {
  if (action !== 'draft' && action !== 'submit') {
    return Promise.reject(new Error('不支持的保存操作'))
  }
  const url = constants.domain + API_PREFIX + '/' + action
  const token = wx.getStorageSync('token') || ''
  const uploadFiles = files || []

  return new Promise((resolve, reject) => {
    if (uploadFiles.length) {
      wx.uploadFile({
        url: url,
        // 开发者工具的基础库校验仍要求顶层 filePath/name 存在；
        // 真正上传的文件列表由 files 提供（同一字段名 files）。
        filePath: uploadFiles[0].path,
        name: 'files',
        files: uploadFiles.map(file => ({ name: 'files', filePath: file.path })),
        header: { token: token },
        formData: fields,
        timeout: 180000,
        success: res => {
          const body = parseBody(res.data)
          if (res.statusCode >= 200 && res.statusCode < 300 && body.code == 0) {
            resolve(body)
          } else {
            reject(responseError(body, '保存失败（HTTP ' + res.statusCode + '）'))
          }
        },
        fail: err => {
          reject(new Error((err && err.errMsg) || '上传失败，请稍后重试'))
        }
      })
      return
    }

    const boundary = '----WuyueReportBoundary' + Date.now() + Math.floor(Math.random() * 100000)
    wx.request({
      url: url,
      method: 'POST',
      data: buildMultipartBody(fields, boundary),
      header: {
        token: token,
        'Content-Type': 'multipart/form-data; boundary=' + boundary
      },
      timeout: 180000,
      success: res => {
        const body = parseBody(res.data)
        if (res.statusCode >= 200 && res.statusCode < 300 && body.code == 0) {
          resolve(body)
        } else {
          reject(responseError(body, '保存失败（HTTP ' + res.statusCode + '）'))
        }
      },
      fail: err => {
        reject(new Error((err && err.errMsg) || '保存失败，请稍后重试'))
      }
    })
  })
}

/**
 * 更新已提交案件的进展及立案金额。与 PC 端一致，使用 multipart/form-data
 * 提交 id、filing_amount 和 case_progress 三个字段。
 */
function saveProgress (id, caseProgress, filingAmount) {
  const url = constants.domain + API_PREFIX + '/progress'
  const token = wx.getStorageSync('token') || ''
  const boundary = '----WuyueReportBoundary' + Date.now() + Math.floor(Math.random() * 100000)
  const fields = {
    id: id === null || id === undefined ? '' : String(id),
    filing_amount: filingAmount === null || filingAmount === undefined ? '' : String(filingAmount),
    case_progress: caseProgress === null || caseProgress === undefined ? '' : String(caseProgress)
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url: url,
      method: 'POST',
      data: buildMultipartBody(fields, boundary),
      header: {
        token: token,
        'Content-Type': 'multipart/form-data; boundary=' + boundary
      },
      timeout: 30000,
      success: res => {
        const body = parseBody(res.data)
        if (res.statusCode >= 200 && res.statusCode < 300 && body.code == 0) {
          resolve(body)
        } else {
          reject(responseError(body, '更新案件进展失败（HTTP ' + res.statusCode + '）'))
        }
      },
      fail: err => {
        reject(new Error((err && err.errMsg) || '更新案件进展失败，请稍后重试'))
      }
    })
  })
}

function getHeader (headers, name) {
  const wanted = name.toLowerCase()
  const keys = Object.keys(headers || {})
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() === wanted) {
      return String(headers[keys[i]] || '')
    }
  }
  return ''
}

/**
 * 下载某个附件。params 与 PC 端一致：按列表序号传 index，
 * 打包下载时传 category。返回可直接预览/保存的本地临时路径。
 */
function downloadMedia (id, params) {
  const clean = cleanParams(params || {})
  const query = Object.keys(clean)
    .map(key => encodeURIComponent(key) + '=' + encodeURIComponent(clean[key]))
    .join('&')
  const url = constants.domain + API_PREFIX + '/media/' + encodeURIComponent(id) +
    (query ? '?' + query : '')

  return new Promise((resolve, reject) => {
    wx.downloadFile({
      url: url,
      header: {
        token: wx.getStorageSync('token') || ''
      },
      timeout: 180000,
      success: res => {
        if (res.statusCode !== 200) {
          reject(new Error('附件下载失败（HTTP ' + res.statusCode + '）'))
          return
        }
        const contentType = getHeader(res.header, 'content-type').toLowerCase()
        if (contentType.indexOf('application/json') >= 0 || contentType.indexOf('text/html') >= 0) {
          wx.getFileSystemManager().readFile({
            filePath: res.tempFilePath,
            encoding: 'utf8',
            success: file => {
              let message = '附件不可用，请检查文件是否存在'
              try {
                const body = parseBody(file.data)
                if (body.msg) message = body.msg
              } catch (e) {}
              reject(new Error(message))
            },
            fail: () => {
              reject(new Error('附件不可用，请检查文件是否存在'))
            }
          })
          return
        }
        resolve(res.tempFilePath)
      },
      fail: err => {
        reject(new Error((err && err.errMsg) || '附件下载失败，请稍后重试'))
      }
    })
  })
}

function pad2 (value) {
  value = String(value)
  return value.length >= 2 ? value : '0' + value
}

function formatNow (date) {
  date = date || new Date()
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()) +
    ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes()) + ':' + pad2(date.getSeconds())
}

function splitDateTime (value) {
  const text = value == null ? '' : String(value)
  const matched = text.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/)
  if (matched) {
    return { date: matched[1], clock: matched[2] }
  }
  return {
    date: /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : '',
    clock: ''
  }
}

function mergeDatePart (value, date) {
  const text = value == null ? '' : String(value)
  const clock = text.match(/\d{2}:\d{2}(?::\d{2})?/)
  return date + ' ' + (clock ? clock[0] : '00:00:00')
}

function mergeTimePart (value, clock) {
  const parts = splitDateTime(value)
  const date = parts.date || formatNow().slice(0, 10)
  return date + ' ' + clock + ':00'
}

function typeName (value) {
  const found = INSURANCE_TYPES.find(item => String(item.value) === String(value))
  return found ? found.name : ''
}

function isVideoName (name) {
  return /\.(mp4|mov|webm)$/i.test(String(name || ''))
}

function formatCopyValue (field, row) {
  const value = row[field.key]
  if (value === undefined || value === null) return ''
  if (field.date) return String(value).slice(0, 10)
  return String(value)
}

function buildCopyText (row) {
  row = row || {}
  return COPY_FIELDS
    .filter(field => !field.optional || row[field.key])
    .map(field => field.label + '：' + formatCopyValue(field, row))
    .join('\n')
}

module.exports = {
  API_PREFIX,
  INSURANCE_TYPES,
  COPY_FIELDS,
  init,
  list,
  match,
  info,
  saveCase,
  saveProgress,
  downloadMedia,
  formatNow,
  splitDateTime,
  mergeDatePart,
  mergeTimePart,
  typeName,
  isVideoName,
  buildCopyText
}
