/* eslint-disable @typescript-eslint/no-unused-vars */
import type { BlankNode, Literal, NamedNode } from '@rdfjs/types'
import type { Prettify, TypedQuery } from '@shapething/typed-sparql'

interface QueryResult {
  graph: NamedNode
  contact: NamedNode
  labelPath?: NamedNode
  labelOrder?: NamedNode | BlankNode | Literal
  label?: Literal
  familyName?: Literal
  givenName?: Literal
  classification?: Literal
  tag?: Literal
}

declare const _default: TypedQuery<Prettify<QueryResult>>
export default _default
