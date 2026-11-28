/**
 * A pane that shows one packet: the dissection, the bytes and the layers. Each is made the same way and differs only
 * in its body, so the kind is made here once:
 *
 *  - its params are `{ capture, n }`, and it follows a selected packet, so the packet list or a lesson's step moves it;
 *  - its body sits in the pane's scrolling body, behind the capture's states (loading, failed, a file to open again,
 *    a number past the end), and gets the capture, the packet and its lit field (`useField`);
 *  - a file opened again from its "missing" state shows the same packet number, here.
 */
import type { ComponentType } from "react";
import { definePane, type PaneOptionsReact, type PaneProps } from "jali-layout/react";
import type { Capture, Packet } from "#src/packets/types.ts";
import { PaneBody } from "#src/ui/molecules/pane-body.tsx";
import { packetOf, type PacketAt } from "../refs";
import { useField, type PacketField } from "./field";
import { PacketGate } from "./gate";

const packetParams = { capture: String, n: Number };

export type PacketPaneProps = PaneProps<typeof packetParams> & {
  capture: Capture;
  packet: Packet;
  field: PacketField;
};

type PacketPaneOptions = Omit<PaneOptionsReact<PacketAt>, "params" | "follow" | "Component"> & {
  /** The pane's body's class, after `pane-body`: "pk-bytes". */
  className: string;
  /** When the body is a landmark of its own: its name. */
  region?: (params: PacketAt) => string;
  Body: ComponentType<PacketPaneProps>;
};

export function definePacketPane<const K extends string>(
  kind: K,
  { className, region, Body, ...options }: PacketPaneOptions,
) {
  function PacketPane(props: PaneProps<typeof packetParams>) {
    const { params, openHere } = props;
    return (
      <PaneBody
        className={className}
        {...(region ? { role: "region", "aria-label": region(params) } : {})}
      >
        <PacketGate {...params} onOpened={(capture) => openHere(pane({ ...params, capture }))}>
          {(capture, packet) => <WithField {...props} capture={capture} packet={packet} />}
        </PacketGate>
      </PaneBody>
    );
  }
  /** The body, with its packet's lit field: a component of its own, as the field is read by a hook. */
  function WithField(props: Omit<PacketPaneProps, "field">) {
    return <Body {...props} field={useField(props.capture.id, props.packet.n)} />;
  }
  PacketPane.displayName = `PacketPane(${kind})`;
  const pane = definePane(kind, {
    ...options,
    params: packetParams,
    follow: packetOf,
    Component: PacketPane,
  });
  return pane;
}
