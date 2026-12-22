# jali-layout/testing

Create a test instance, simulate input and check what a pane reports.

For a complete test that runs an action and checks the result, see [Test your layouts](../guides/testing.md).

## Make an instance

### createTestJali

*function*, from `jali-layout/testing`

```ts
createTestJali(options: TestJaliOptions): { jali: Jali; location: TestLocation }
```

Returns a fresh `jali` instance and its in-memory `location`. Pass `search` to simulate opening a link or `size` to test a specific viewport. The default size is 1440 × 900.

Storage and URL changes stay in memory. The instance uses Mac shortcuts on every platform and leaves DOM focus alone. It keeps the features you supply and routes URL sync through the test location.

### testJaliOptions

*function*, from `jali-layout/testing`

```ts
testJaliOptions(options?: { search?: string; size?: { width: number; height: number } }): { options: Partial<JaliOptions>; location: TestLocation }
```

Use this when your app creates Jali through its own factory. Pass the returned `options` to the factory and read URL changes from `location`. Merge test features last, as in `[...defaultFeatures(), ...(options.features ?? [])]`, so the in-memory location wins.

## Report, read and answer

### reportUnsaved

*function*, from `jali-layout/testing`

```ts
reportUnsaved(jali: AnyJali, pane: string, what: string | null): ActionResult
```

What a rendered pane's `useUnsaved` reports: `what` is unsaved in `pane`, or nothing is (`null`).

### reportPaneState

*function*, from `jali-layout/testing`

```ts
reportPaneState(jali: AnyJali, pane: string, key: string, value: unknown): ActionResult
```

What a rendered pane's `usePaneState` keeps: `value` under `key`, for the object the pane shows.

### paneStateOf

*function*, from `jali-layout/testing`

```ts
paneStateOf(jali: AnyJali, pane: string): Record<string, unknown> | undefined
```

A pane's own state, for the object it shows now.

### discardQuestion

*function*, from `jali-layout/testing`

```ts
discardQuestion(jali: AnyJali): { panes: readonly string[] } | null
```

"Discard unsaved changes?", while it is asked: the panes that would lose work.

### answerDiscard

*function*, from `jali-layout/testing`

```ts
answerDiscard(jali: AnyJali, answer: "discard" | "keep"): ActionResult
```

Answers the question as the person would: Discard makes the change it held, Keep editing doesn't.

### chooserRequest

*function*, from `jali-layout/testing`

```ts
chooserRequest(jali: AnyJali): ChooseOptions<unknown> | null
```

What `jali.dialogs.choose` is asking the person now, or `null`. Choose by calling its `onChoose`.

### lastAnnouncement

*function*, from `jali-layout/testing`

```ts
lastAnnouncement(jali: AnyJali): string
```

The last thing the instance said to assistive technology.

## Types

### TestJaliOptions

*type*, from `jali-layout/testing`

```ts
interface TestJaliOptions extends JaliOptions { search?: string }
```

`createTestJali`'s options: an instance's, and the link it opens on.

### TestLocation

*type*, from `jali-layout/testing`

```ts
type TestLocation = LocationPort & { entries: string[]; visit(search: string): void }
```

An address in memory: `entries` lists every address written, and `visit` changes it as Back or a router link would.
