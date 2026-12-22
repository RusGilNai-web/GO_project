import { useState } from 'react'
import type { User } from '../api/types'

export function useFriendSearch(friends: User[] | undefined) {
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const found = friends?.filter(({ name, id }) => name.toLowerCase().includes(needle) || String(id).startsWith(needle))
  return { query, setQuery, found }
}
