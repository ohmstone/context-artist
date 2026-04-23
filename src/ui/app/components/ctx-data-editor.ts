import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { JsonValue, JsonObject, JsonArray } from '../shared/json.ts'

type ValueType = 'string' | 'number' | 'boolean' | 'null' | 'object' | 'array'

const VALUE_TYPES: readonly ValueType[] = ['string', 'number', 'boolean', 'null', 'object', 'array']

function isValueType(v: string): v is ValueType {
  return (VALUE_TYPES as readonly string[]).includes(v)
}

function isJsonObject(v: JsonValue): v is JsonObject {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function detectType(v: JsonValue): ValueType {
  if (v === null) return 'null'
  if (typeof v === 'boolean') return 'boolean'
  if (typeof v === 'number') return 'number'
  if (Array.isArray(v)) return 'array'
  if (typeof v === 'object') return 'object'
  return 'string'
}

@customElement('ctx-data-editor')
export class CtxDataEditor extends LitElement {
  @property({ attribute: false }) value: JsonObject | JsonArray = {}
  @property({ type: Boolean }) readonly = false

  static styles = [hostStyles, css`
    :host { display: block; font-size: 0.8rem; }
    .root-mode { display: flex; gap: 6px; align-items: center; margin-bottom: 8px; }
    .root-mode button {
      font-family: inherit; font-size: 0.72rem; padding: 2px 8px;
      border: 1px solid #3a3a3e; background: #18181b; color: #aaa;
      border-radius: 3px; cursor: pointer;
    }
    .root-mode button.active { border-color: #6b6bff; color: #6b6bff; }
    .rows { display: flex; flex-direction: column; gap: 4px; }
    .row { display: flex; gap: 4px; align-items: flex-start; }
    .key-input, .val-input {
      font-family: inherit; font-size: 0.78rem; background: #18181b;
      border: 1px solid #2a2a2e; color: #d4d4d4; padding: 3px 6px;
      border-radius: 3px; flex: 1; min-width: 0;
    }
    .key-input { flex: 0 0 120px; }
    .type-select {
      font-family: inherit; font-size: 0.72rem; background: #18181b;
      border: 1px solid #2a2a2e; color: #aaa; padding: 2px 4px;
      border-radius: 3px; flex: 0 0 auto;
    }
    .bool-toggle {
      font-family: inherit; font-size: 0.78rem; padding: 3px 8px;
      border: 1px solid #2a2a2e; background: #18181b; color: #d4d4d4;
      border-radius: 3px; cursor: pointer; flex: 1;
    }
    .null-badge {
      color: #777; font-size: 0.75rem; padding: 3px 6px; flex: 1;
    }
    .del-btn {
      font-family: inherit; font-size: 0.7rem; padding: 2px 6px;
      border: 1px solid #3a3a3e; background: transparent; color: #aaa;
      border-radius: 3px; cursor: pointer; flex-shrink: 0;
    }
    .del-btn:hover { color: #e87070; border-color: #e87070; }
    .add-btn {
      font-family: inherit; font-size: 0.72rem; padding: 3px 8px;
      border: 1px dashed #3a3a3e; background: transparent; color: #aaa;
      border-radius: 3px; cursor: pointer; margin-top: 4px; align-self: flex-start;
    }
    .add-btn:hover { color: #ccc; border-color: #555; }
    .nested { margin-left: 12px; border-left: 1px solid #2a2a2e; padding-left: 8px; margin-top: 4px; }
  `]

  private _emit() {
    this.dispatchEvent(new CustomEvent<JsonObject | JsonArray>('data-change', { detail: this.value, bubbles: true, composed: true }))
  }

  private _isArray(): boolean {
    return Array.isArray(this.value)
  }

  private _setMode(toArray: boolean) {
    const val = this.value
    if (toArray && !Array.isArray(val)) {
      this.value = Object.values(val)
    } else if (!toArray && Array.isArray(val)) {
      const obj: JsonObject = {}
      val.forEach((v, i) => { obj[String(i)] = v })
      this.value = obj
    }
    this._emit()
    this.requestUpdate()
  }

  private _getEntries(): [string, JsonValue][] {
    const val = this.value
    if (Array.isArray(val)) return val.map((v, i) => [String(i), v])
    return Object.entries(val)
  }

  private _update(key: string, newVal: JsonValue) {
    const val = this.value
    if (Array.isArray(val)) {
      const arr: JsonArray = [...val]
      arr[Number(key)] = newVal
      this.value = arr
    } else {
      this.value = { ...val, [key]: newVal }
    }
    this._emit()
    this.requestUpdate()
  }

  private _updateKey(oldKey: string, newKey: string) {
    const val = this.value
    if (Array.isArray(val)) return
    const entries = Object.entries(val)
    const idx = entries.findIndex(([k]) => k === oldKey)
    if (idx < 0) return
    entries[idx] = [newKey, entries[idx][1]]
    this.value = Object.fromEntries(entries)
    this._emit()
    this.requestUpdate()
  }

  private _delete(key: string) {
    const val = this.value
    if (Array.isArray(val)) {
      this.value = val.filter((_, i) => String(i) !== key)
    } else {
      const rec: JsonObject = { ...val }
      delete rec[key]
      this.value = rec
    }
    this._emit()
    this.requestUpdate()
  }

  private _add() {
    const val = this.value
    if (Array.isArray(val)) {
      this.value = [...val, '']
    } else {
      let key = 'field'
      let n = 0
      while (key in val) key = `field${++n}`
      this.value = { ...val, [key]: '' }
    }
    this._emit()
    this.requestUpdate()
  }

  private _changeType(key: string, val: JsonValue, newType: ValueType) {
    let converted: JsonValue
    switch (newType) {
      case 'string': converted = String(val ?? ''); break
      case 'number': converted = Number(val) || 0; break
      case 'boolean': converted = Boolean(val); break
      case 'null': converted = null; break
      case 'object': converted = {}; break
      case 'array': converted = []; break
    }
    this._update(key, converted)
  }

  private _renderValue(key: string, val: JsonValue) {
    const t = detectType(val)
    const typeSelect = this.readonly ? '' : html`
      <select class="type-select" @change=${(e: Event) => {
        if (!(e.target instanceof HTMLSelectElement)) return
        const newType = e.target.value
        if (isValueType(newType)) this._changeType(key, val, newType)
      }}>
        <option value="string" ?selected=${t === 'string'}>str</option>
        <option value="number" ?selected=${t === 'number'}>num</option>
        <option value="boolean" ?selected=${t === 'boolean'}>bool</option>
        <option value="null" ?selected=${t === 'null'}>null</option>
        <option value="object" ?selected=${t === 'object'}>obj</option>
        <option value="array" ?selected=${t === 'array'}>arr</option>
      </select>
    `

    if (t === 'null') return html`${typeSelect}<span class="null-badge">null</span>`
    if (t === 'boolean') return html`${typeSelect}
      <button class="bool-toggle" @click=${() => !this.readonly && this._update(key, !val)}>${val ? 'true' : 'false'}</button>`
    if (t === 'object' || t === 'array') {
      const nested = isJsonObject(val) ? val : Array.isArray(val) ? val : {}
      return html`${typeSelect}
        <div class="nested">
          <ctx-data-editor
            .value=${nested}
            ?readonly=${this.readonly}
            @data-change=${(e: CustomEvent<JsonObject | JsonArray>) => { e.stopPropagation(); this._update(key, e.detail) }}
          ></ctx-data-editor>
        </div>`
    }
    // string or number
    return html`${typeSelect}
      <input class="val-input" type="text" .value=${String(val)}
        ?readonly=${this.readonly}
        @input=${(e: Event) => {
          if (!(e.target instanceof HTMLInputElement)) return
          const raw = e.target.value
          this._update(key, t === 'number' ? (Number(raw) || 0) : raw)
        }}
      />`
  }

  render() {
    const isArr = this._isArray()
    const entries = this._getEntries()

    return html`
      ${!this.readonly ? html`
        <div class="root-mode">
          <button class="${!isArr ? 'active' : ''}" @click=${() => this._setMode(false)} title="Object mode">{}</button>
          <button class="${isArr ? 'active' : ''}" @click=${() => this._setMode(true)} title="Array mode">[]</button>
        </div>
      ` : ''}
      <div class="rows">
        ${entries.map(([key, val]) => html`
          <div class="row">
            ${!isArr ? html`
              <input class="key-input" type="text" .value=${key} ?readonly=${this.readonly}
                @blur=${(e: Event) => {
                  if (e.target instanceof HTMLInputElement) this._updateKey(key, e.target.value)
                }}
              />
            ` : ''}
            ${this._renderValue(key, val)}
            ${!this.readonly ? html`
              <button class="del-btn" title="Remove" @click=${() => this._delete(key)}>X</button>
            ` : ''}
          </div>
        `)}
      </div>
      ${!this.readonly ? html`
        <button class="add-btn" @click=${this._add}>+ Add ${isArr ? 'item' : 'field'}</button>
      ` : ''}
    `
  }
}
