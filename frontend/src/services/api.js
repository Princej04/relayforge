import axios from 'axios'

const api = axios.create({ timeout: 10000 })

export async function getHealth() {
  const response = await api.get('/health', {
    validateStatus: (status) => status === 200 || status === 503,
  })
  return response.data.data
}