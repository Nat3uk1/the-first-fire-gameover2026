// Ambient declarations for runtime-provided system modules.
// The Decentraland runtime supplies '~system/*' at execution time and the
// bundler treats them as externals; these declarations only serve tsc.
declare module '~system/RestrictedActions' {
  export interface MovePlayerToRequest {
    newRelativePosition: { x: number; y: number; z: number }
    cameraTarget?: { x: number; y: number; z: number }
  }
  export function movePlayerTo(body: MovePlayerToRequest): Promise<unknown>
}
