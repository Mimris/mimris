/* Copyright (C) 1998-2020 by Northwoods Software Corporation. All Rights Reserved.
 * Retained from the source GoJSApp module. */
import * as go from 'gojs';
import { normalizeLinkPoints } from '../runtime/linkData.js';

export function isTransientRoutedLink(routing: any): boolean {
  if (routing === go.Link.Orthogonal || routing === go.Link.AvoidsNodes) return true;
  const normalized = String(routing || "").trim();
  return normalized === "Orthogonal" || normalized === "AvoidsNodes";
}

export function getPreservedRouting(...sources: any[]): string {
  for (let i = 0; i < sources.length; i++) {
    const value = sources[i];
    if (value === go.Link.Orthogonal) return "Orthogonal";
    if (value === go.Link.AvoidsNodes) return "AvoidsNodes";
    if (value === go.Link.Normal) return "Normal";
    const normalized = String(value || "").trim();
    if (normalized === "Orthogonal" || normalized === "AvoidsNodes" || normalized === "Normal") {
      return normalized;
    }
  }
  return "Normal";
}

export function sanitizeModifiedLinkDataForReact(link: any): any {
  if (!link || typeof link !== "object") return link;
  const normalizedFromPort = typeof link.fromPort === "string" ? link.fromPort : "";
  const normalizedToPort = typeof link.toPort === "string" ? link.toPort : "";
  const isRoutedLink = isTransientRoutedLink(link.routing);
  const nextLink: any = {
    ...link,
    fromPort: normalizedFromPort,
    toPort: normalizedToPort,
    points: normalizeLinkPoints(link.points),
  };
  const hasPersistableManualPoints =
    Boolean(nextLink.__manualPath) &&
    Array.isArray(nextLink.points) &&
    nextLink.points.length >= 4;
  // For routed links, ignore default auto-route geometry, but keep explicit reshaped paths.
  if (isRoutedLink && !hasPersistableManualPoints) {
    delete nextLink.points;
  }
  return nextLink;
}

export function reanchorManualLinkPoints(
  link: go.Link,
  rawPoints: any,
  options: { anchorFrom?: boolean; anchorTo?: boolean } = {}
): number[] | null {
  const points = normalizeLinkPoints(rawPoints);
  if (!Array.isArray(points) || points.length < 4) return null;
  const nextPoints = [...points];
  const anchor = (isFrom: boolean) => {
    const node = isFrom ? link.fromNode : link.toNode;
    const port = (isFrom ? link.fromPort : link.toPort) || node?.port;
    if (!node || !port) return;

    const step = isFrom ? 2 : -2;
    const endpoint = isFrom ? 0 : points.length - 2;
    const adjacent = endpoint + step;
    const current = new go.Point(points[endpoint], points[endpoint + 1]);
    const toward = new go.Point(points[adjacent], points[adjacent + 1]);
    const anchored = current.copy();
    const orthogonal = link.isOrthogonal && points.length > 4;
    const dx = toward.x - current.x;
    const dy = toward.y - current.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const center = port.getDocumentPoint(go.Spot.Center);
    if (orthogonal) {
      // Project from the moved port along the original segment's axis and side.
      const distance = (Math.sign(horizontal ? dx : dy) || (isFrom ? 1 : -1)) * 100000;
      toward.setTo(center.x + (horizontal ? distance : 0), center.y + (horizontal ? 0 : distance));
    }
    try {
      link.getLinkPointFromPoint(node, port, center, toward, isFrom, anchored);
    } catch (_) {
      return;
    }
    nextPoints[endpoint] = anchored.x;
    nextPoints[endpoint + 1] = anchored.y;
    if (!orthogonal) return;

    // Move every collinear stub up to the first bend.
    const axis = horizontal ? 1 : 0;
    for (let i = adjacent; i > 0 && i < points.length - 2; i += step) {
      if (Math.abs(points[i + axis] - points[endpoint + axis]) >= 0.01) break;
      nextPoints[i + axis] = horizontal ? anchored.y : anchored.x;
    }
  };

  if (options.anchorFrom !== false) anchor(true);
  if (options.anchorTo !== false) anchor(false);
  return nextPoints;
}

export function shiftManualLinkEndpointSegments(
  rawPoints: any,
  options: {
    moveFrom?: { dx: number; dy: number } | null;
    moveTo?: { dx: number; dy: number } | null;
  }
): number[] | null {
  const points = normalizeLinkPoints(rawPoints);
  if (!Array.isArray(points) || points.length < 4) return null;
  const nextPoints = [...points];
  // When both endpoints move together (a Pool/Lane drag), translate the full
  // route.  For one-endpoint drags, preserve the user’s bends and only
  // re-anchor the endpoint segment afterwards.
  if (options.moveFrom && options.moveTo &&
      Math.abs(options.moveFrom.dx - options.moveTo.dx) < 0.01 &&
      Math.abs(options.moveFrom.dy - options.moveTo.dy) < 0.01) {
    for (let i = 0; i + 1 < nextPoints.length; i += 2) {
      nextPoints[i] += options.moveFrom.dx;
      nextPoints[i + 1] += options.moveFrom.dy;
    }
  }
  return nextPoints;
}
