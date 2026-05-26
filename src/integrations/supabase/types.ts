export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      app_config: {
        Row: {
          blue_label: string
          green_label: string
          id: number
          updated_at: string
          vapid_private_key: string | null
          vapid_public_key: string | null
        }
        Insert: {
          blue_label?: string
          green_label?: string
          id?: number
          updated_at?: string
          vapid_private_key?: string | null
          vapid_public_key?: string | null
        }
        Update: {
          blue_label?: string
          green_label?: string
          id?: number
          updated_at?: string
          vapid_private_key?: string | null
          vapid_public_key?: string | null
        }
        Relationships: []
      }
      defect_analytics: {
        Row: {
          defect_crack: number
          defect_dim: number
          defect_foreign: number
          defect_pin_bend: number
          defect_scratch: number
          defect_screw: number
          id: number
          ng_loadcell_count: number
          ng_other_count: number
          ng_robot1_count: number
          ng_robot2_count: number
          ng_robot3_count: number
          ng_v1_count: number
          ng_v2_count: number
          supplement_runs: number
          updated_at: string
          window_size: number
        }
        Insert: {
          defect_crack?: number
          defect_dim?: number
          defect_foreign?: number
          defect_pin_bend?: number
          defect_scratch?: number
          defect_screw?: number
          id?: number
          ng_loadcell_count?: number
          ng_other_count?: number
          ng_robot1_count?: number
          ng_robot2_count?: number
          ng_robot3_count?: number
          ng_v1_count?: number
          ng_v2_count?: number
          supplement_runs?: number
          updated_at?: string
          window_size?: number
        }
        Update: {
          defect_crack?: number
          defect_dim?: number
          defect_foreign?: number
          defect_pin_bend?: number
          defect_scratch?: number
          defect_screw?: number
          id?: number
          ng_loadcell_count?: number
          ng_other_count?: number
          ng_robot1_count?: number
          ng_robot2_count?: number
          ng_robot3_count?: number
          ng_v1_count?: number
          ng_v2_count?: number
          supplement_runs?: number
          updated_at?: string
          window_size?: number
        }
        Relationships: []
      }
      factory_status: {
        Row: {
          active_order_id: string | null
          blue_qty: number
          current_process: string
          current_weight: number
          defect_qty: number
          good_qty: number
          green_qty: number
          id: number
          updated_at: string
        }
        Insert: {
          active_order_id?: string | null
          blue_qty?: number
          current_process?: string
          current_weight?: number
          defect_qty?: number
          good_qty?: number
          green_qty?: number
          id: number
          updated_at?: string
        }
        Update: {
          active_order_id?: string | null
          blue_qty?: number
          current_process?: string
          current_weight?: number
          defect_qty?: number
          good_qty?: number
          green_qty?: number
          id?: number
          updated_at?: string
        }
        Relationships: []
      }
      io_status: {
        Row: {
          branch_route: string
          c1_good_count: number
          c2_defect_count: number
          current_step: number
          d100_target_qty: number
          d101_current_qty: number
          d102_ok_total: number
          d103_ng_total: number
          d104_cycle_ms: number
          d110_product_id: number
          d112_product_type: number
          d114_socket_count: number
          d116_unit_price: number
          d118_total_price: number
          d200_weight: number
          d300_defect_type: number
          d400_bad_idx: number
          d502_weight_g: number
          d504_weight_expected: number
          d506_weight_tolerance: number
          d610_elev_pos: number
          defect_scratch_count: number
          defect_screw_count: number
          id: number
          m0_system_run: boolean
          m10_system_start: boolean
          m100_route_ok: boolean
          m101_good: boolean
          m102_defect: boolean
          m20_v1_ok: boolean
          m200_route_ng: boolean
          m21_v1_ng: boolean
          m300_scada_ok: boolean
          m301_scada_ng: boolean
          m400_step_ng: number
          m410_supplement: boolean
          m500_hmi_alarm: boolean
          unit_price: number
          updated_at: string
          x0_start_button: boolean
          x0_status: boolean
          x004_conv1_arrival: boolean
          x005_conv3_arrival: boolean
          x006_conv4_arrival: boolean
          x007_cyl_fwd_done: boolean
          x008_cyl_rev_done: boolean
          x009_submotor_pos: boolean
          x010_emergency: boolean
          x010_stopper_up_done: boolean
          x011_stopper_down_done: boolean
          x012_process_entry: boolean
          x013_robot1_done: boolean
          x014_robot2_done: boolean
          x015_robot3_done: boolean
          x016_v2_ok: boolean
          x017_v2_ng: boolean
          x018_loadcell_done: boolean
          x020_supply_sensor: boolean
          x021_vision_sensor: boolean
          x1_status: boolean
          x1_stop_button: boolean
          x4_reset_button: boolean
          x4_status: boolean
          y_cyl_rev: boolean
          y_master_conv_fwd: boolean
          y_stopper_down: boolean
          y_stopper_up: boolean
          y_submotor: boolean
          y020_supply_cylinder: boolean
          y025_buzzer: boolean
          y030_conv1: boolean
          y031_conv2: boolean
          y032_conv3: boolean
          y033_conv4: boolean
          y034_conv5: boolean
          y035_conv6: boolean
          y040_robot1: boolean
          y041_robot2: boolean
          y042_robot3: boolean
          y050_elevator: boolean
        }
        Insert: {
          branch_route?: string
          c1_good_count?: number
          c2_defect_count?: number
          current_step?: number
          d100_target_qty?: number
          d101_current_qty?: number
          d102_ok_total?: number
          d103_ng_total?: number
          d104_cycle_ms?: number
          d110_product_id?: number
          d112_product_type?: number
          d114_socket_count?: number
          d116_unit_price?: number
          d118_total_price?: number
          d200_weight?: number
          d300_defect_type?: number
          d400_bad_idx?: number
          d502_weight_g?: number
          d504_weight_expected?: number
          d506_weight_tolerance?: number
          d610_elev_pos?: number
          defect_scratch_count?: number
          defect_screw_count?: number
          id?: number
          m0_system_run?: boolean
          m10_system_start?: boolean
          m100_route_ok?: boolean
          m101_good?: boolean
          m102_defect?: boolean
          m20_v1_ok?: boolean
          m200_route_ng?: boolean
          m21_v1_ng?: boolean
          m300_scada_ok?: boolean
          m301_scada_ng?: boolean
          m400_step_ng?: number
          m410_supplement?: boolean
          m500_hmi_alarm?: boolean
          unit_price?: number
          updated_at?: string
          x0_start_button?: boolean
          x0_status?: boolean
          x004_conv1_arrival?: boolean
          x005_conv3_arrival?: boolean
          x006_conv4_arrival?: boolean
          x007_cyl_fwd_done?: boolean
          x008_cyl_rev_done?: boolean
          x009_submotor_pos?: boolean
          x010_emergency?: boolean
          x010_stopper_up_done?: boolean
          x011_stopper_down_done?: boolean
          x012_process_entry?: boolean
          x013_robot1_done?: boolean
          x014_robot2_done?: boolean
          x015_robot3_done?: boolean
          x016_v2_ok?: boolean
          x017_v2_ng?: boolean
          x018_loadcell_done?: boolean
          x020_supply_sensor?: boolean
          x021_vision_sensor?: boolean
          x1_status?: boolean
          x1_stop_button?: boolean
          x4_reset_button?: boolean
          x4_status?: boolean
          y_cyl_rev?: boolean
          y_master_conv_fwd?: boolean
          y_stopper_down?: boolean
          y_stopper_up?: boolean
          y_submotor?: boolean
          y020_supply_cylinder?: boolean
          y025_buzzer?: boolean
          y030_conv1?: boolean
          y031_conv2?: boolean
          y032_conv3?: boolean
          y033_conv4?: boolean
          y034_conv5?: boolean
          y035_conv6?: boolean
          y040_robot1?: boolean
          y041_robot2?: boolean
          y042_robot3?: boolean
          y050_elevator?: boolean
        }
        Update: {
          branch_route?: string
          c1_good_count?: number
          c2_defect_count?: number
          current_step?: number
          d100_target_qty?: number
          d101_current_qty?: number
          d102_ok_total?: number
          d103_ng_total?: number
          d104_cycle_ms?: number
          d110_product_id?: number
          d112_product_type?: number
          d114_socket_count?: number
          d116_unit_price?: number
          d118_total_price?: number
          d200_weight?: number
          d300_defect_type?: number
          d400_bad_idx?: number
          d502_weight_g?: number
          d504_weight_expected?: number
          d506_weight_tolerance?: number
          d610_elev_pos?: number
          defect_scratch_count?: number
          defect_screw_count?: number
          id?: number
          m0_system_run?: boolean
          m10_system_start?: boolean
          m100_route_ok?: boolean
          m101_good?: boolean
          m102_defect?: boolean
          m20_v1_ok?: boolean
          m200_route_ng?: boolean
          m21_v1_ng?: boolean
          m300_scada_ok?: boolean
          m301_scada_ng?: boolean
          m400_step_ng?: number
          m410_supplement?: boolean
          m500_hmi_alarm?: boolean
          unit_price?: number
          updated_at?: string
          x0_start_button?: boolean
          x0_status?: boolean
          x004_conv1_arrival?: boolean
          x005_conv3_arrival?: boolean
          x006_conv4_arrival?: boolean
          x007_cyl_fwd_done?: boolean
          x008_cyl_rev_done?: boolean
          x009_submotor_pos?: boolean
          x010_emergency?: boolean
          x010_stopper_up_done?: boolean
          x011_stopper_down_done?: boolean
          x012_process_entry?: boolean
          x013_robot1_done?: boolean
          x014_robot2_done?: boolean
          x015_robot3_done?: boolean
          x016_v2_ok?: boolean
          x017_v2_ng?: boolean
          x018_loadcell_done?: boolean
          x020_supply_sensor?: boolean
          x021_vision_sensor?: boolean
          x1_status?: boolean
          x1_stop_button?: boolean
          x4_reset_button?: boolean
          x4_status?: boolean
          y_cyl_rev?: boolean
          y_master_conv_fwd?: boolean
          y_stopper_down?: boolean
          y_stopper_up?: boolean
          y_submotor?: boolean
          y020_supply_cylinder?: boolean
          y025_buzzer?: boolean
          y030_conv1?: boolean
          y031_conv2?: boolean
          y032_conv3?: boolean
          y033_conv4?: boolean
          y034_conv5?: boolean
          y035_conv6?: boolean
          y040_robot1?: boolean
          y041_robot2?: boolean
          y042_robot3?: boolean
          y050_elevator?: boolean
        }
        Relationships: []
      }
      io_status_b: {
        Row: {
          active_order_id: string | null
          id: number
          raw_io: Json
          updated_at: string
        }
        Insert: {
          active_order_id?: string | null
          id?: number
          raw_io?: Json
          updated_at?: string
        }
        Update: {
          active_order_id?: string | null
          id?: number
          raw_io?: Json
          updated_at?: string
        }
        Relationships: []
      }
      loadcell_health: {
        Row: {
          bridge_started_at: string | null
          drop_events: number
          id: number
          last_ng_at: string | null
          last_pass_at: string | null
          last_reconnect_at: string | null
          ng_low_confidence: number
          ng_outside_range: number
          ng_total: number
          noise_drift_ratio: number | null
          noise_std_g_baseline: number | null
          noise_std_g_recent: number | null
          pass_12pin: number
          pass_8pin: number
          reconnect_total: number
          updated_at: string
        }
        Insert: {
          bridge_started_at?: string | null
          drop_events?: number
          id?: number
          last_ng_at?: string | null
          last_pass_at?: string | null
          last_reconnect_at?: string | null
          ng_low_confidence?: number
          ng_outside_range?: number
          ng_total?: number
          noise_drift_ratio?: number | null
          noise_std_g_baseline?: number | null
          noise_std_g_recent?: number | null
          pass_12pin?: number
          pass_8pin?: number
          reconnect_total?: number
          updated_at?: string
        }
        Update: {
          bridge_started_at?: string | null
          drop_events?: number
          id?: number
          last_ng_at?: string | null
          last_pass_at?: string | null
          last_reconnect_at?: string | null
          ng_low_confidence?: number
          ng_outside_range?: number
          ng_total?: number
          noise_drift_ratio?: number | null
          noise_std_g_baseline?: number | null
          noise_std_g_recent?: number | null
          pass_12pin?: number
          pass_8pin?: number
          reconnect_total?: number
          updated_at?: string
        }
        Relationships: []
      }
      loadcell_live: {
        Row: {
          adapter: string | null
          connection: string
          consecutive_failures: number
          deviation_g: number | null
          deviation_pct: number | null
          health: string
          id: number
          last_sample_age_s: number | null
          product_class: string | null
          range_max_g: number | null
          range_min_g: number | null
          range_nominal_g: number | null
          reconnect_attempts: number
          sample_hz_target: number | null
          total_failures: number
          total_samples: number
          updated_at: string
          uptime_s: number | null
          verdict: string
          weight_g: number
        }
        Insert: {
          adapter?: string | null
          connection?: string
          consecutive_failures?: number
          deviation_g?: number | null
          deviation_pct?: number | null
          health?: string
          id?: number
          last_sample_age_s?: number | null
          product_class?: string | null
          range_max_g?: number | null
          range_min_g?: number | null
          range_nominal_g?: number | null
          reconnect_attempts?: number
          sample_hz_target?: number | null
          total_failures?: number
          total_samples?: number
          updated_at?: string
          uptime_s?: number | null
          verdict?: string
          weight_g?: number
        }
        Update: {
          adapter?: string | null
          connection?: string
          consecutive_failures?: number
          deviation_g?: number | null
          deviation_pct?: number | null
          health?: string
          id?: number
          last_sample_age_s?: number | null
          product_class?: string | null
          range_max_g?: number | null
          range_min_g?: number | null
          range_nominal_g?: number | null
          reconnect_attempts?: number
          sample_hz_target?: number | null
          total_failures?: number
          total_samples?: number
          updated_at?: string
          uptime_s?: number | null
          verdict?: string
          weight_g?: number
        }
        Relationships: []
      }
      loadcell_samples: {
        Row: {
          id: number
          raw: number | null
          source: string | null
          ts: string
          weight_g: number
        }
        Insert: {
          id?: number
          raw?: number | null
          source?: string | null
          ts?: string
          weight_g: number
        }
        Update: {
          id?: number
          raw?: number | null
          source?: string | null
          ts?: string
          weight_g?: number
        }
        Relationships: []
      }
      loadcell_verdicts: {
        Row: {
          confidence: number | null
          deviation_g: number | null
          deviation_pct: number | null
          id: number
          product_class: string | null
          range_nominal_g: number | null
          reason: string | null
          ts: string
          verdict: string
          weight_g: number
        }
        Insert: {
          confidence?: number | null
          deviation_g?: number | null
          deviation_pct?: number | null
          id?: number
          product_class?: string | null
          range_nominal_g?: number | null
          reason?: string | null
          ts?: string
          verdict: string
          weight_g: number
        }
        Update: {
          confidence?: number | null
          deviation_g?: number | null
          deviation_pct?: number | null
          id?: number
          product_class?: string | null
          range_nominal_g?: number | null
          reason?: string | null
          ts?: string
          verdict?: string
          weight_g?: number
        }
        Relationships: []
      }
      orders: {
        Row: {
          baseline_defect: number | null
          baseline_good: number | null
          completed_at: string | null
          created_at: string
          id: string
          produced_qty: number
          product_type: string
          started_at: string | null
          status: string
          system: string
          target_qty: number
          updated_at: string
        }
        Insert: {
          baseline_defect?: number | null
          baseline_good?: number | null
          completed_at?: string | null
          created_at?: string
          id?: string
          produced_qty?: number
          product_type: string
          started_at?: string | null
          status?: string
          system?: string
          target_qty: number
          updated_at?: string
        }
        Update: {
          baseline_defect?: number | null
          baseline_good?: number | null
          completed_at?: string | null
          created_at?: string
          id?: string
          produced_qty?: number
          product_type?: string
          started_at?: string | null
          status?: string
          system?: string
          target_qty?: number
          updated_at?: string
        }
        Relationships: []
      }
      plc_mapping: {
        Row: {
          address: string
          created_at: string
          description: string | null
          id: string
          system: string
          tag_name: string
          updated_at: string
        }
        Insert: {
          address: string
          created_at?: string
          description?: string | null
          id?: string
          system?: string
          tag_name: string
          updated_at?: string
        }
        Update: {
          address?: string
          created_at?: string
          description?: string | null
          id?: string
          system?: string
          tag_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      production_logs: {
        Row: {
          created_at: string
          defect_type: string | null
          description: string | null
          detect_stage: string | null
          event_type: string
          id: string
          order_id: string | null
          process_step: number | null
          weight: number | null
        }
        Insert: {
          created_at?: string
          defect_type?: string | null
          description?: string | null
          detect_stage?: string | null
          event_type: string
          id?: string
          order_id?: string | null
          process_step?: number | null
          weight?: number | null
        }
        Update: {
          created_at?: string
          defect_type?: string | null
          description?: string | null
          detect_stage?: string | null
          event_type?: string
          id?: string
          order_id?: string | null
          process_step?: number | null
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "production_logs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          label: string | null
          p256dh: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          label?: string | null
          p256dh: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          label?: string | null
          p256dh?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cleanup_loadcell_samples: {
        Args: { keep_hours?: number }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
