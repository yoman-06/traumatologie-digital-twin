export type OrthoMode = 'simulation' | 'demo'

export type Pose6 = { x: number; y: number; z: number; roll: number; pitch: number; yaw: number }

export type SimulationStep = {
  action: string
  duration_s: number
  transforms: Record<string, number[][]>
}

export type SimulationPlan = {
  kind: string
  scenario: string
  source: string
  source_label?: string
  mode?: string
  random_fracture?: boolean
  fracture_seed?: number | null
  carriage_initial_x_mm?: number
  carriage_delta_x_mm?: number
  platform_initial_pose_mm_deg?: Pose6
  servo_horn_initial_deg?: number[]
  initial_transforms?: Record<string, number[][]>
  pair_id?: string | null
  action?: string
  reason?: string
  admissible?: boolean
  servo_deltas?: Record<string, number>
  poses_available?: boolean
  class_id: number
  class_name: string
  mount_roll_deg: number
  target_gap_mm: number
  initial_gap_mm: number
  final_gap_mm: number
  admissible: boolean
  carriage_x_mm: number
  platform_target_offset_mm: { x_mm: number; y_mm: number; z_mm: number }
  platform_target_pose_mm_deg: Pose6
  platform_home_pose_mm_deg: Pose6
  current_position: Pose6
  target_position: Pose6
  proposed_movement: {
    delta_x: number; delta_y: number; delta_z: number
    delta_yaw: number; delta_pitch: number; delta_roll: number
  }
  steps_plan: Array<Record<string, unknown>>
  servo_horn_delta_deg: number[]
  s7_horn_angle_deg: number
  platform_horn_angles_valid: boolean
  steps: SimulationStep[]
  verification: {
    target_platform_x_mm: number
    platform_delta_x_mm: number
    total_bone_approach_mm: number
    rel_final_error_mm: number
    rel_final_error_deg: number
    rod_len_error_max_mm: number
    s7_angle_deg: number
    s7_link_length_home_mm: number
    s7_link_length_cur_mm: number
  }
}

export type SimulationExecution = {
  id: number
  sessionId: string
  planId: string
  steps: SimulationStep[]
}

export type SimulationMessage = {
  type: string
  state?: string
  status?: string
  mode?: string
  session_id?: string
  plan_id?: string
  plan?: SimulationPlan
  steps?: SimulationStep[]
  decision?: string
  message?: string
}
