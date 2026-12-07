import * as go from 'gojs';

// Setting points alone does not prevent GoJS from recomputing an invalidated
// route when a node's bindings and bounds settle after a drop.
export class PreservedSelfLink extends go.Link {
  override computePoints(): boolean {
    const preview = (this.diagram as any)?.__manualLinkMovePreview?.get(String(this.data?.key));
    const hasManualPath = this.data?.__manualPath ?? this.data?.relshipview?.__manualPath;
    const tool = this.diagram?.currentTool;
    if ((!preview && !hasManualPath) || !this.fromNode || !this.toNode ||
        tool instanceof go.LinkReshapingTool || tool instanceof go.RelinkingTool) {
      return super.computePoints();
    }
    const route = [preview, this.data?.points, this.data?.relshipview?.points]
      .map(source => source instanceof go.List
        ? source.toArray().flatMap((point: go.Point) => [point.x, point.y]) : source)
      .find(points => Array.isArray(points) && points.length >= 4 &&
        points.length % 2 === 0 && points.every(Number.isFinite));
    // Bounds/bindings settle again during Reload. A saved ordinary route needs
    // the same protection as a self-loop, or the router picks new attachment sides.
    if (route) {
      this.clearPoints();
      for (let index = 0; index < route.length; index += 2) {
        this.addPoint(new go.Point(route[index], route[index + 1]));
      }
      return true;
    }
    return super.computePoints();
  }
}
