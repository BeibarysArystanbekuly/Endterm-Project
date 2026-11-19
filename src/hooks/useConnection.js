import { useSyncExternalStore } from 'react'
import { getConnectionSnapshot, subscribeToConnection } from '../services/connection.js'

export default function useConnection() {
  return useSyncExternalStore(subscribeToConnection, getConnectionSnapshot)
}
