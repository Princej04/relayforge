import axios from 'axios'

const KEY_NAME = 'relayforge_api_key'

export const getApiKey = () => sessionStorage.getItem(KEY_NAME)
export const saveApiKey = (key) => sessionStorage.setItem(KEY_NAME, key)
export const clearApiKey = () => sessionStorage.removeItem(KEY_NAME)

const api = axios.create({ baseURL: '/api/v1', timeout: 10000 })

api.interceptors.request.use((config) => {
  config.headers['X-API-Key'] = getApiKey()
  return config
})

api.interceptors.response.use(undefined, (error) => {
  // A wrong key sends the user back to the key screen
  if (error.response?.status === 401) {
    clearApiKey()
    window.location.reload()
  }
  return Promise.reject(error)
})

export function errorMessage(error) {
  const body = error.response?.data?.error
  if (!body) return 'Cannot reach the API'
  const details = body.details?.map((d) => `${d.field}: ${d.message}`).join(', ')
  return details ? `${body.message} (${details})` : body.message
}

export const getSummary = async () => (await api.get('/metrics/summary')).data.data

export const listDestinations = async (page) =>
  (await api.get('/destinations', { params: { page, limit: 10 } })).data

export const createDestination = (body) => api.post('/destinations', body)
export const updateDestination = (id, body) => api.patch(`/destinations/${id}`, body)
export const deactivateDestination = (id) => api.delete(`/destinations/${id}`)
export const listEvents = async (page) =>
  (await api.get('/events', { params: { page, limit: 10 } })).data

export const listDeadLetters = async (page) =>
  (await api.get('/dlq', { params: { page, limit: 10 } })).data

export const getDelivery = async (id) => (await api.get(`/deliveries/${id}`)).data.data

export const getAttempts = async (id) =>
  (await api.get(`/deliveries/${id}/attempts`, { params: { limit: 100 } })).data

export const replayDelivery = (id) => api.post(`/dlq/${id}/replay`)