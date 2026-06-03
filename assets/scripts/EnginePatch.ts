/**
 * Engine compatibility patch.
 *
 * Cocos Creator 3.8.x preview adds profiler nodes (PROFILER_NODE, Profiler_Root)
 * under the scene root with _uiProps=true but no UITransform component.
 * When PointerEventDispatcher._sortPointerEventProcessorList iterates nodes,
 * it calls _getUITransformComp()→cameraPriority on those nodes and crashes.
 *
 * This patch returns a stub { cameraPriority: 0 } when _getUITransformComp
 * returns null on a node flagged with _uiProps, preventing the null-reference crash.
 */

import { Node } from 'cc';

let _patched = false;

/**
 * Walk the scene tree and clear _uiProps on any node that has the flag set
 * but is missing a UITransform component.  The Cocos Creator 3.8 preview
 * server sets _uiProps on the scene root and profiler debug nodes, which
 * causes PointerEventDispatcher._sortPointerEventProcessorList to call
 * _getUITransformComp()→cameraPriority on them.  Even a stub that returns
 * cameraPriority: 0 causes a secondary crash because the sort comparator
 * walks the parent chain and hits `null.parent` when reaching the scene root.
 *
 * The safest fix: prevent those nodes from ever entering the pointer-event
 * priority sort by clearing the flag that the engine uses as the gate.
 */
function _fixMissingUITransform(root: Node): void {
    if ((root as any)._uiProps) {
        const uit = (root as any)._getUITransformComp();
        if (!uit) {
            (root as any)._uiProps = false;
            console.log('[EnginePatch] cleared _uiProps on node:', root.name);
        }
    }
    for (const child of root.children) {
        _fixMissingUITransform(child);
    }
}

export function applyEnginePatch(): void {
    if (_patched) return;
    _patched = true;

    // Run on the next frame so the scene tree is fully constructed
    const origOnLoad = (cc.director as any)._onSceneLaunched;
    (cc.director as any)._onSceneLaunched = function (...args: any[]) {
        if (origOnLoad) origOnLoad.apply(this, args);
        const scene = cc.director.getScene();
        if (scene) {
            _fixMissingUITransform(scene);
            console.log('[EnginePatch] scene scanned for missing UITransform');
        }
    };

    // Also patch _getUITransformComp defensively: if a node somehow slips
    // through with _uiProps but no UITransform, return a minimal stub that
    // won't crash _sortPointerEventProcessorList.
    const origGetUITransformComp = (Node.prototype as any)._getUITransformComp;
    if (origGetUITransformComp) {
        (Node.prototype as any)._getUITransformComp = function () {
            const result = origGetUITransformComp.call(this);
            if (!result && (this as any)._uiProps) {
                // Defensive: clear the flag so we don't hit this again
                (this as any)._uiProps = false;
                // Return stub with cameraPriority so the current sort pass completes
                return { cameraPriority: 0 };
            }
            return result;
        };
        console.log('[EnginePatch] installed');
    }
}
