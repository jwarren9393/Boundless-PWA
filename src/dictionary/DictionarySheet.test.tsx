// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DictionarySheet from './DictionarySheet'
import type { LookupResult } from './lookup'
import * as point from './wordFromPoint'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const none = (query: string, dictionaryInstalled = true): LookupResult => ({ query, glossary: [], entry: null, dictionaryInstalled, primary: 'none' })

const RESULTS: Record<string, LookupResult> = {
  kwisatz: {
    query: 'kwisatz',
    glossary: [{ packId: 'dune', packName: 'Dune', word: 'Kwisatz', definition: 'A being who can be in many places.\n\n\n\nSee &amp; compare dragon.' }],
    entry: { word: 'kwisatz', senses: [{ partOfSpeech: 'noun', definition: 'An English sense.', synonyms: [] }] },
    dictionaryInstalled: true,
    primary: 'glossary',
  },
  dragon: {
    query: 'dragon',
    glossary: [],
    entry: { word: 'dragon', ipa: '/ˈdɹæɡən/', senses: [{ partOfSpeech: 'noun', definition: 'A mythical reptile.', example: 'The dragon slept.', synonyms: ['wyrm'] }] },
    dictionaryInstalled: true,
    primary: 'dictionary',
  },
}

function setup(initial: string, lookup = vi.fn(async (term: string) => RESULTS[term.toLowerCase()] ?? none(term))) {
  const onClose = vi.fn()
  render(
    <MemoryRouter>
      <DictionarySheet initialTerm={initial} lookup={lookup} onClose={onClose} />
    </MemoryRouter>,
  )
  return { lookup, onClose }
}

describe('DictionarySheet', () => {
  beforeEach(() => {
    vi.spyOn(point, 'wordFromPoint').mockReturnValue(null)
  })

  it('looks up the starting word and shows the glossary above the English entry', async () => {
    const { lookup } = setup('Kwisatz')
    expect(lookup).toHaveBeenCalledWith('Kwisatz')
    await screen.findByTestId('glossary-hit')
    const hit = screen.getByTestId('glossary-hit')
    const entry = screen.getByTestId('dictionary-entry')
    expect(hit.compareDocumentPosition(entry) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(hit.textContent).toContain('Glossary · Dune')
    expect(hit.textContent).toContain('See & compare dragon.') // entities decoded
    expect(hit.textContent).not.toContain('\n\n\n') // blank-line runs squeezed
  })

  it('shows the dictionary entry with pronunciation, example and synonyms', async () => {
    setup('dragon')
    await screen.findByTestId('dictionary-entry')
    const text = screen.getByTestId('dictionary-entry').textContent!
    expect(text).toContain('/ˈdɹæɡən/')
    expect(text).toContain('The dragon slept.')
    expect(text).toContain('Synonyms: wyrm')
  })

  it('supports typed look-ups and a back-stack of nested look-ups', async () => {
    setup('Kwisatz')
    await screen.findByTestId('glossary-hit')
    expect(screen.queryByLabelText('Back to previous word')).toBeNull()

    fireEvent.change(screen.getByLabelText('Look up a word'), { target: { value: 'dragon' } })
    fireEvent.click(screen.getByRole('button', { name: 'Look up' }))
    await screen.findByTestId('dictionary-entry')
    expect(screen.queryByTestId('glossary-hit')).toBeNull()

    const back = screen.getByLabelText('Back to previous word')
    expect(back.textContent).toContain('Kwisatz')
    fireEvent.click(back)
    await screen.findByTestId('glossary-hit')
    expect(screen.queryByLabelText('Back to previous word')).toBeNull()
  })

  it('looks up the word you tap inside a definition (nested look-up)', async () => {
    const { lookup } = setup('Kwisatz')
    const definition = (await screen.findByTestId('glossary-hit')).querySelector('[data-lookup]')!
    vi.mocked(point.wordFromPoint).mockReturnValue('dragon')
    fireEvent.click(definition)
    await waitFor(() => expect(lookup).toHaveBeenCalledWith('dragon'))
    await screen.findByText('A mythical reptile.')
    expect(screen.getByLabelText('Back to previous word')).toBeTruthy()
  })

  it('ignores taps that are not on a word, or not on definition text', async () => {
    const { lookup } = setup('Kwisatz')
    const definition = (await screen.findByTestId('glossary-hit')).querySelector('[data-lookup]')!
    fireEvent.click(definition) // wordFromPoint → null
    fireEvent.click(screen.getByText('Glossary · Dune'))
    expect(lookup).toHaveBeenCalledTimes(1)
  })

  it('explains how to install a dictionary when nothing is found and none is installed', async () => {
    setup('Zzyzx', vi.fn(async (t: string) => none(t, false)))
    await screen.findByTestId('lookup-none')
    expect(screen.getByText(/No English dictionary is installed/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Dictionary & glossaries/ }).getAttribute('href')).toBe('/settings/dictionary')
  })

  it('opens empty (just the typing box) when there is no starting word', () => {
    const { lookup } = setup('')
    expect(lookup).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Look up a word')).toBeTruthy()
  })

  it('closes with the ✕ button', () => {
    const { onClose } = setup('')
    fireEvent.click(screen.getByLabelText('Close Dictionary'))
    expect(onClose).toHaveBeenCalled()
  })

  it('reports a failed look-up', async () => {
    setup('boom', vi.fn(async () => Promise.reject(new Error('db closed'))))
    await screen.findByRole('alert')
  })
})
