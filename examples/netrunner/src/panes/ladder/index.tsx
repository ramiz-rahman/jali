/**
 * The ladder: a capture's main conversation as a trace, the capturing host on the left and the other side on the
 * right. A log of its packets, told in chapters (the handshake, the request, the response, a loss, the teardown),
 * beside the wire, where each packet is an arrow taking half a round trip to cross, so a round trip draws its V.
 * Replay runs it in capture order. Picking a packet selects it, so the dissection and bytes beside it follow.
 * Narrow, it grows down, never sideways (diagram.tsx).
 */
import type { ObjectRef } from "jali-layout";
import { definePane, useCommands, useJali, useJaliState, type PaneProps } from "jali-layout/react";
import { ArrowRightLeft } from "lucide-react";
import { useState } from "react";
import { Select } from "#src/vendor/cyberspec/components/ui/select.tsx";
import { captureTitle, counterpart } from "#src/packets/captures.ts";
import {
  HOST,
  conversationOf,
  conversationsOf,
  defaultConversation,
  ladderOf,
} from "#src/packets/ladder.ts";
import type { Capture } from "#src/packets/types.ts";
import { Empty } from "#src/ui/molecules/states.tsx";
import { PaneBody } from "#src/ui/molecules/pane-body.tsx";
import { CaptureGate } from "../packet-pane/gate";
import { Provenance } from "../packet-pane/head";
import { selectUpstream } from "../lab";
import { compare } from "../compare";
import { packet } from "../packet";
import { packetOf } from "../refs";
import { LadderDiagram } from "./diagram";

const ladderParams = { capture: String };

function LadderView({
  params,
  node,
  select,
  openHere,
  openBeside,
}: PaneProps<typeof ladderParams>) {
  const other = counterpart(params.capture);
  useCommands([
    {
      id: "compare",
      title: `Compare with ${captureTitle(other)} beside`,
      run: () => openBeside(compare({ a: params.capture, b: other })),
    },
  ]);
  return (
    <PaneBody className="pk-ladder-pane">
      <CaptureGate id={params.capture} onOpened={(capture) => openHere(ladder({ capture }))}>
        {(capture) => <LadderBody capture={capture} node={node} select={select} />}
      </CaptureGate>
    </PaneBody>
  );
}

function LadderBody({
  capture,
  node,
  select,
}: { capture: Capture } & Pick<PaneProps, "node" | "select">) {
  const jali = useJali();
  // The packet in view: the list's (or lesson's) selection when this ladder follows one, else its own.
  const source = useJaliState((s) => (node.linkedTo ? s.selection[node.linkedTo]?.ref : undefined));
  const own = useJaliState((s) => s.selection[node.id]?.ref);
  const pick = (r: ObjectRef | undefined) => {
    const at = packetOf(r);
    return at?.capture === capture.id ? at.n : undefined;
  };
  const current = pick(source) ?? pick(own);
  const selectPacket = (n: number) =>
    selectUpstream(jali, { node, select }, packet({ capture: capture.id, n }));

  // Which conversation: the one the packet in view belongs to, so picking a packet anywhere brings its conversation
  // here; else the last one shown, else the capture's best. The host's whole traffic, once chosen, stays until
  // another is chosen, since most packets are in it.
  const [shown, setShown] = useState<{ capture: string; key: string }>();
  const kept = shown?.capture === capture.id ? shown.key : undefined;
  const followed =
    current !== undefined && kept !== HOST ? conversationOf(capture, current) : undefined;
  const key = followed ?? kept ?? defaultConversation(capture);
  if (key !== kept) setShown({ capture: capture.id, key });
  const model = ladderOf(capture, key);
  const conversations = conversationsOf(capture);
  const opened = conversations.filter((c) => c.handshake);
  const joined = conversations.filter((c) => !c.handshake && c.key !== HOST);
  const option = (c: (typeof conversations)[number]) => ({ value: c.key, label: c.label });
  // Choosing a conversation shows its first packet, so the panes following this one go with it.
  const choose = (next: string) => {
    setShown({ capture: capture.id, key: next });
    const first = ladderOf(capture, next).arrows[0];
    if (next !== HOST && first) selectPacket(first.n);
  };
  const picker =
    conversations.length > 2 ? (
      <div className="pk-ladder-pick">
        <Select
          label="Conversation"
          options={[
            ...(opened.length
              ? [{ label: "Handshake captured", options: opened.slice(0, 40).map(option) }]
              : []),
            ...(joined.length
              ? [{ label: "Joined mid-way", options: joined.slice(0, 40).map(option) }]
              : []),
            { label: "All traffic", options: [option(conversations.at(-1)!)] },
          ]}
          value={key}
          onValueChange={(v) => v && v !== key && choose(v)}
        />
      </div>
    ) : undefined;
  return (
    <>
      <div className="pk-packet-head">
        <p className="pk-packet-title">
          <b>{capture.title}</b>
        </p>
        <Provenance capture={capture} />
      </div>
      {model.arrows.length ? (
        <LadderDiagram
          model={model}
          capture={capture}
          current={current}
          onPick={selectPacket}
          label={`Sequence diagram of ${capture.title}`}
          idPrefix={node.id}
          controls={picker}
        />
      ) : (
        <Empty title="No conversation to draw">
          None of this capture's packets are to or from one host.
        </Empty>
      )}
      {model.omitted > 0 ? (
        <p className="pk-muted">{model.omitted} packets outside this conversation are not drawn.</p>
      ) : null}
    </>
  );
}

export const ladder = definePane("ladder", {
  params: ladderParams,
  title: "Ladder",
  icon: ArrowRightLeft,
  width: { min: 300, comfortable: 480, max: 820 },
  height: { min: 200 },
  // A list or a lesson selects packet({ capture, n }): draw that packet's capture, with the packet marked.
  follow: (s) => {
    const at = packetOf(s);
    return at && { capture: at.capture };
  },
  Component: LadderView,
});
