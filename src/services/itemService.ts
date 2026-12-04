import {
  addItem, discardItem, adjustItem, listItems,
  listTransactions
} from '@/utils/cloud'
import type {
  AddItemInput, DiscardItemInput, AdjustItemInput, ListItemsFilter,
  Item, Transaction
} from '@/models/item'

export async function createItem(input: AddItemInput) {
  return addItem(input)
}

export async function removeItem(input: DiscardItemInput) {
  return discardItem(input)
}

export async function updateItem(input: AdjustItemInput) {
  return adjustItem(input)
}

export async function fetchItems(filter?: ListItemsFilter) {
  return listItems(filter)
}

export async function fetchTransactions(params?: { itemId?: string; type?: 'add' | 'discard' | 'adjust'; limit?: number }) {
  return listTransactions(params)
}

export type { Item, Transaction }
