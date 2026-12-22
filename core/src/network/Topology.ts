import type { Node } from '@netsim/core/network/node/Node';
import { DEFAULT_NODE_FIELDS } from '@netsim/core/network/node/Node.constants';
import type {
  CreateNodeFields,
  NodeFilters,
  UpdateNodeFields,
} from '@netsim/core/network/node/Node.typedefs';
import {
  DEFAULT_LINK_FIELDS,
  type CreateLinkFields,
  type Link,
  type LinkFilters,
  type UpdateLinkFields,
} from '@netsim/core/network/Link';
import {
  getLinkComplement,
  isLinkWith,
} from '@netsim/core/network/network.helpers';
import type {
  CreateRegionFields,
  Region,
} from '@netsim/core/network/Region';
import { Serial } from '@netsim/core/util/Serial';
import { pick } from '@netsim/core/util/functional';

export class Topology {
  private regionsSerial = new Serial();
  private regions: Region[] = [];

  private nodesSerial = new Serial();
  private nodes: Node[] = [];

  private linksSerial = new Serial();
  private links: Link[] = [];

  // === REGION ===
  findRegion(regionId: number): Region | null {
    return this.regions.find(
      (region) => region.id === regionId,
    ) ?? null;
  }

  findRegionByLabel(regionLabel: string): Region | null {
    return this.regions.find(
      (region) => region.label === regionLabel,
    ) ?? null;
  }

  getRegion(regionId: number): Region {
    const result = this.findRegion(regionId);

    if (!result) {
      throw Error(`Region with id [${regionId}] does not exist!`);
    }

    return result;
  }

  getRegions(): Region[] {
    return [...this.regions];
  }

  getRegionByLabel(regionLabel: string): Region {
    const result = this.findRegionByLabel(regionLabel);

    if (!result) {
      throw Error(`Region with label [${regionLabel}] does not exist`);
    }

    return result;
  }

  createRegion(fields: CreateRegionFields): Region {
    const { regions, regionsSerial } = this;

    const created = {
      id: regionsSerial.next(),
      ...fields,
    };

    regions.push(created);

    return created;
  }

  // === NODE ===
  getNode(id: number): Node {
    const result = this.nodes.find((node) => node.id === id);

    if (!result) {
      throw Error(`Node with id [${id}] does not exist!`);
    }

    return result;
  }

  getNodes(filters: NodeFilters = {}): Node[] {
    const { nodes } = this;

    const keys = Object.keys(filters) as (keyof NodeFilters)[];

    return nodes.filter((node) => (
      keys.every((key) => (
        filters[key] === undefined || node[key] === filters[key]
      ))
    ));
  }

  getLinkedNodes(nodeId: number): Node[] {
    const { nodes, links } = this;

    const nodeLinks = links.filter(isLinkWith(nodeId));
    const linkedNodeIds = nodeLinks.map(getLinkComplement(nodeId));

    return nodes.filter(({ id }) => linkedNodeIds.includes(id));
  }

  getNodesByRegion(regionId: number): Node[] {
    return this.nodes.filter(
      (node) => node.regionId === regionId,
    );
  }

  getNodesByRegionLabel(regionLabel: string): Node[] {
    const region = this.getRegionByLabel(regionLabel);

    return this.nodes.filter(
      (node) => node.regionId === region.id,
    );
  }

  createNode(fields: CreateNodeFields): Node {
    const { nodes, nodesSerial } = this;

    const created = {
      id: nodesSerial.next(),
      ...DEFAULT_NODE_FIELDS,
      ...fields,
    };

    nodes.push(created);

    return created;
  }

  createManyNodes(records: CreateNodeFields[]): Node[] {
    const { nodes, nodesSerial } = this;

    const created = records.map((fields) => ({
      id: nodesSerial.next(),
      ...DEFAULT_NODE_FIELDS,
      ...fields,
    }));

    nodes.push(...created);

    return created;
  }

  updateNode(fields: UpdateNodeFields) {
    const { nodes } = this;

    const index = nodes.findIndex((node) => node.id === fields.id);

    nodes[index] = {
      ...nodes[index],
      ...fields,
    };
  }

  updateManyNodes(records: UpdateNodeFields[]) {
    for (const fields of records) {
      this.updateNode(fields);
    }
  }

  deleteNode(id: number): Node {
    const { nodes, links } = this;

    const index = nodes.findIndex((node) => node.id === id);

    if (index === -1) {
      throw new Error(`Node with id [${id}] does not exist`);
    }

    const deleted = nodes.splice(index, 1)[0];

    const linksToDelete = links
      .filter(isLinkWith(id))
      .map(pick('id'));

    this.deleteManyLinks(linksToDelete);

    return deleted;
  }

  // === LINK ===
  findLinkBetween(a: number, b: number): Link | null {
    const { links } = this;

    return links.find((link) => {
      const isDirect = link.sourceId === a && link.targetId === b;
      const isReverse = link.sourceId === b && link.targetId === a;

      return isDirect || isReverse;
    }) ?? null;
  }

  findLinksWith(nodeId: number): Link[] {
    const { links } = this;

    return links.filter(isLinkWith(nodeId));
  }

  getLink(id: number): Link {
    const result = this.links.find((link) => link.id === id);

    if (!result) {
      throw Error(`Link with id [${id}] does not exist!`);
    }

    return result;
  }

  getLinks(filters: LinkFilters = {}): Link[] {
    const { links } = this;

    const keys = Object.keys(filters) as (keyof LinkFilters)[];

    return links.filter((link) => (
      keys.every((key) => (
        filters[key] === undefined || link[key] === filters[key]
      ))
    ));
  }

  getLinkBetween(a: number, b: number): Link {
    const result = this.findLinkBetween(a, b);

    if (!result) {
      throw Error(`Link between nodes [${a}] and [${b}] does not exist!`);
    }

    return result;
  }

  createLink(fields: CreateLinkFields) {
    const { links, linksSerial } = this;

    links.push({
      id: linksSerial.next(),
      ...DEFAULT_LINK_FIELDS,
      ...fields,
    });
  }

  createManyLinks(records: CreateLinkFields[]) {
    const { links, linksSerial } = this;

    const created = records.map((fields) => ({
      id: linksSerial.next(),
      ...DEFAULT_LINK_FIELDS,
      ...fields,
    }));

    links.push(...created);

    return created;
  }

  updateLink(fields: UpdateLinkFields) {
    const { links } = this;

    const index = links.findIndex((link) => link.id === fields.id);

    links[index] = {
      ...links[index],
      ...fields,
    };
  }

  updateManyLinks(records: UpdateLinkFields[]) {
    for (const fields of records) {
      this.updateLink(fields);
    }
  }

  deleteLink(id: number): Link {
    const { links } = this;

    const index = links.findIndex((link) => link.id === id);

    if (index === -1) {
      throw new Error(`Link with id [${id}] does not exist`);
    }

    return links.splice(index, 1)[0];
  }

  deleteManyLinks(ids: number[]) {
    for (const id of ids) {
      this.deleteLink(id);
    }
  }
}
