/* eslint-disable @typescript-eslint/no-unused-vars */
import type { BlankNode, Literal, NamedNode } from '@rdfjs/types'
import type { Prettify, TypedQuery } from '@shapething/typed-sparql'

interface QueryResult {
  property: NamedNode
  domain: NamedNode | BlankNode | Literal
  includedDomain: NamedNode
  range: NamedNode | BlankNode | Literal
  includedRange: NamedNode
  shape: NamedNode | BlankNode
  target?: NamedNode | BlankNode | Literal
  datatype?: NamedNode
}

declare const _default: TypedQuery<Prettify<QueryResult>>
export default _default
