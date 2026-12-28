import axios from 'axios'

const apiBaseUrl = import.meta.env.VITE_API_URL || (
  import.meta.env.PROD
    ? 'https://unique-collection-ei99.onrender.com/api'
    : 'http://localhost:5000/api'
)

const api = axios.create({ baseURL: apiBaseUrl, timeout: 12000, withCredentials: true })
api.interceptors.request.use((config) => {
  return config
})

export default api
