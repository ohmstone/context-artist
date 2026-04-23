import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'

export enum Icon { COPY = 'C', DOWN = 'D', EDIT = 'E', OK = 'K', QUIT = 'Q', UP = 'U', RM = 'X', NULL = '' }

@customElement('ctx-icon')
export class CtxIcon extends LitElement {
  @property({ type: String }) icon: Icon = Icon.NULL

  static styles = [hostStyles, css`
    :host { font-family: "icons"; }
    [icon] {
      font-family: inherit;
      font-style: normal;
      font-weight: normal;
      speak: never;

      display: inline-block;
      text-decoration: inherit;
      text-align: center;
      font-variant: normal;
      text-transform: none;
      line-height: 1em;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
  `]

  render() {
    return html`<span icon>${this.icon}</span>`
  }
}
