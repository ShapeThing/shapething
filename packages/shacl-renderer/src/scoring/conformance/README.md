# Widget scoring conformance cases

Each folder is one call of the SHACL UI score function (section 4.5), with everything it needs:

- `scoring.ttl` - the scoring graph
- `shapes.ttl` - the shapes graph
- `data.ttl` - the data graph
- `case.json` - `shapeNode` (an IRI), an optional `focusNode` (`{ "iri" }` or
  `{ "literal", "datatype"?, "language"? }`), and `expected`: the ordered results as
  `[shui:widget, WidgetScore, shui:score lexical form]`, or `"error"` when the score function has
  to raise one.

A conforming implementation returns exactly `expected` for every case. Points the specification
leaves open are settled here the same way as in this renderer: several shui:shapesGraphShape /
shui:dataGraphShape values on one matcher all have to conform, several shui:WidgetAcceptMatcher
instances for one widget all have to accept it, and two WidgetScores with the same score and widget
are ordered by their own IRI. Validation step 2 ("not a subject in the target graph") is read as
"not a node of the target graph": a focus node that occurs as a subject or as an object passes it
(cases 06 and 09).

`../conformance.test.ts` runs them against this package.
