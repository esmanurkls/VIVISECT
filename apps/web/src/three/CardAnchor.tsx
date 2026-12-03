import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

export interface AnchorPoint {
  x: number
  y: number
  visible: boolean
}

export interface CardAnchorProps {
  /** World position of the point above the failing building, e.g. [x, height + 0.9, z]. Null or absent: nothing is projected. */
  target?: [number, number, number] | null
  onAnchor?: (p: AnchorPoint) => void
}

const THRESHOLD_PX = 0.5

/**
 * Projects a world point to screen pixels (relative to the canvas) every frame.
 * Calls onAnchor only when the pixel position moves by 0.5 px or more, or when
 * visibility changes. Renders nothing.
 */
export function CardAnchor({ target, onAnchor }: CardAnchorProps) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const vec = useRef(new THREE.Vector3())
  const last = useRef<AnchorPoint | null>(null)
  const cb = useRef(onAnchor)
  cb.current = onAnchor

  // Target removed: report a single hidden anchor, then stay silent.
  const hasTarget = !!target
  useEffect(() => {
    if (!hasTarget && last.current && last.current.visible) {
      last.current = { x: last.current.x, y: last.current.y, visible: false }
      cb.current?.(last.current)
    }
    if (hasTarget) last.current = null // force a fresh report for a new target
  }, [hasTarget])

  const tx = target?.[0]
  const ty = target?.[1]
  const tz = target?.[2]
  useEffect(() => {
    last.current = null
  }, [tx, ty, tz])

  useFrame(() => {
    if (tx === undefined || ty === undefined || tz === undefined) return
    const v = vec.current.set(tx, ty, tz).project(camera)
    const x = (v.x * 0.5 + 0.5) * size.width
    const y = (-v.y * 0.5 + 0.5) * size.height
    const visible = v.z > -1 && v.z < 1 && Number.isFinite(x) && Number.isFinite(y)
    const prev = last.current
    if (
      prev &&
      prev.visible === visible &&
      Math.abs(prev.x - x) < THRESHOLD_PX &&
      Math.abs(prev.y - y) < THRESHOLD_PX
    ) {
      return
    }
    const next = { x, y, visible }
    last.current = next
    cb.current?.(next)
  })

  return null
}

export default CardAnchor
