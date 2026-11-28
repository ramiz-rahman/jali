/**
 * Kinds for the engine tests, written as an app writes them with `definePane` but with no framework: core's
 * `defineKind`, so a test reads like an app's (`note({ id: 1 })`) and needs no React. What a framework adapter adds
 * (a `Component`) is taken and ignored.
 */
import type {
  PaneDefinition,
  PaneKindBase,
  PaneOptions,
  ParamsDeclaration,
  ParamsOf,
} from "@jali/core";
import { defineKind } from "@jali/core/adapter";

export function definePane<
  const K extends string,
  const T extends ParamsDeclaration | undefined = undefined,
>(
  kind: K,
  options: PaneOptions<ParamsOf<T>> & { params?: T; Component?: unknown },
): PaneDefinition<ParamsOf<T>, PaneKindBase, K> {
  const { Component: _, ...rest } = options;
  return defineKind<ParamsOf<T>, PaneKindBase, K>({ ...rest, kind } as unknown as PaneKindBase & {
    kind: K;
  });
}
