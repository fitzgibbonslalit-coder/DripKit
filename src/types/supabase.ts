export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '17.1';
  };
  public: {
    Tables: {
      friend_duels: {
        Row: {
          created_at: string;
          id: number;
          me_account_id: string;
          me_display_name: string;
          me_kd: number;
          me_top_rank: string | null;
          me_winrate: number;
          me_wins: number;
          opponent_account_id: string;
          opponent_display_name: string;
          opponent_kd: number;
          opponent_top_rank: string | null;
          opponent_winrate: number;
          opponent_wins: number;
          score_me: number;
          score_opponent: number;
          stats_private: boolean;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: never;
          me_account_id: string;
          me_display_name: string;
          me_kd?: number;
          me_top_rank?: string | null;
          me_winrate?: number;
          me_wins?: number;
          opponent_account_id: string;
          opponent_display_name: string;
          opponent_kd?: number;
          opponent_top_rank?: string | null;
          opponent_winrate?: number;
          opponent_wins?: number;
          score_me?: number;
          score_opponent?: number;
          stats_private?: boolean;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          me_account_id?: string;
          me_display_name?: string;
          me_kd?: number;
          me_top_rank?: string | null;
          me_winrate?: number;
          me_wins?: number;
          opponent_account_id?: string;
          opponent_display_name?: string;
          opponent_kd?: number;
          opponent_top_rank?: string | null;
          opponent_winrate?: number;
          opponent_wins?: number;
          score_me?: number;
          score_opponent?: number;
          stats_private?: boolean;
          user_id?: string;
        };
        Relationships: [];
      };
      public_combo_likes: {
        Row: {
          combo_id: number;
          created_at: string;
          user_id: string;
        };
        Insert: {
          combo_id: number;
          created_at?: string;
          user_id: string;
        };
        Update: {
          combo_id?: number;
          created_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'public_combo_likes_combo_id_fkey';
            columns: ['combo_id'];
            isOneToOne: false;
            referencedRelation: 'public_combos';
            referencedColumns: ['id'];
          },
        ];
      };
      public_combos: {
        Row: {
          author_display_name: string;
          author_user_id: string | null;
          backpack_id: string | null;
          contrail_id: string | null;
          created_at: string;
          glider_id: string | null;
          harmony_score: number;
          id: number;
          likes_count: number;
          name: string;
          outfit_icon: string | null;
          outfit_id: string;
          outfit_name: string;
          pickaxe_id: string | null;
          share_code: string;
          shoe_id: string | null;
          variants: Json;
          wrap_id: string | null;
        };
        Insert: {
          author_display_name?: string;
          author_user_id?: string | null;
          backpack_id?: string | null;
          contrail_id?: string | null;
          created_at?: string;
          glider_id?: string | null;
          harmony_score?: number;
          id?: never;
          likes_count?: number;
          name: string;
          outfit_icon?: string | null;
          outfit_id: string;
          outfit_name: string;
          pickaxe_id?: string | null;
          share_code: string;
          shoe_id?: string | null;
          variants?: Json;
          wrap_id?: string | null;
        };
        Update: {
          author_display_name?: string;
          author_user_id?: string | null;
          backpack_id?: string | null;
          contrail_id?: string | null;
          created_at?: string;
          glider_id?: string | null;
          harmony_score?: number;
          id?: never;
          likes_count?: number;
          name?: string;
          outfit_icon?: string | null;
          outfit_id?: string;
          outfit_name?: string;
          pickaxe_id?: string | null;
          share_code?: string;
          shoe_id?: string | null;
          variants?: Json;
          wrap_id?: string | null;
        };
        Relationships: [];
      };
      saved_presets: {
        Row: {
          backpack_id: string | null;
          client_preset_id: string;
          contrail_id: string | null;
          glider_id: string | null;
          harmony_score: number;
          id: number;
          name: string;
          outfit_id: string;
          pickaxe_id: string | null;
          preset_created_at: number;
          share_code: string | null;
          shoe_id: string | null;
          updated_at: string;
          user_id: string;
          variants: Json;
          wrap_id: string | null;
        };
        Insert: {
          backpack_id?: string | null;
          client_preset_id: string;
          contrail_id?: string | null;
          glider_id?: string | null;
          harmony_score?: number;
          id?: never;
          name: string;
          outfit_id: string;
          pickaxe_id?: string | null;
          preset_created_at: number;
          share_code?: string | null;
          shoe_id?: string | null;
          updated_at?: string;
          user_id: string;
          variants?: Json;
          wrap_id?: string | null;
        };
        Update: {
          backpack_id?: string | null;
          client_preset_id?: string;
          contrail_id?: string | null;
          glider_id?: string | null;
          harmony_score?: number;
          id?: never;
          name?: string;
          outfit_id?: string;
          pickaxe_id?: string | null;
          preset_created_at?: number;
          share_code?: string | null;
          shoe_id?: string | null;
          updated_at?: string;
          user_id?: string;
          variants?: Json;
          wrap_id?: string | null;
        };
        Relationships: [];
      };
      shop_history_snapshots: {
        Row: {
          created_at: string;
          highlights: Json;
          max_gap_days: number;
          min_price: number;
          recorded_at: number;
          shop_date: string;
          submitted_by: string | null;
          top_sections: Json;
          total_items: number;
          vaulted_150_count: number;
        };
        Insert: {
          created_at?: string;
          highlights?: Json;
          max_gap_days?: number;
          min_price?: number;
          recorded_at: number;
          shop_date: string;
          submitted_by?: string | null;
          top_sections?: Json;
          total_items: number;
          vaulted_150_count?: number;
        };
        Update: {
          created_at?: string;
          highlights?: Json;
          max_gap_days?: number;
          min_price?: number;
          recorded_at?: number;
          shop_date?: string;
          submitted_by?: string | null;
          top_sections?: Json;
          total_items?: number;
          vaulted_150_count?: number;
        };
        Relationships: [];
      };
      user_profiles: {
        Row: {
          created_at: string;
          epic_account_id: string | null;
          epic_display_name: string | null;
          locker_ids: Json;
          preferred_language: string;
          season_level: number;
          updated_at: string;
          user_id: string;
          vbucks_balance: number;
          wishlist_ids: Json;
        };
        Insert: {
          created_at?: string;
          epic_account_id?: string | null;
          epic_display_name?: string | null;
          locker_ids?: Json;
          preferred_language?: string;
          season_level?: number;
          updated_at?: string;
          user_id: string;
          vbucks_balance?: number;
          wishlist_ids?: Json;
        };
        Update: {
          created_at?: string;
          epic_account_id?: string | null;
          epic_display_name?: string | null;
          locker_ids?: Json;
          preferred_language?: string;
          season_level?: number;
          updated_at?: string;
          user_id?: string;
          vbucks_balance?: number;
          wishlist_ids?: Json;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export interface PublicComboEntry {
  id: number;
  authorUserId: string | null;
  authorDisplayName: string;
  name: string;
  outfitId: string;
  outfitName: string;
  outfitIcon: string | null;
  backpackId: string | null;
  pickaxeId: string | null;
  gliderId: string | null;
  wrapId: string | null;
  shoeId: string | null;
  contrailId: string | null;
  variants: Record<string, string>;
  harmonyScore: number;
  shareCode: string;
  likesCount: number;
  likedByMe: boolean;
  createdAt: string;
}

export interface DuelHistoryRecord {
  id: string;
  cloudId?: number;
  meAccountId: string;
  meDisplayName: string;
  opponentAccountId: string;
  opponentDisplayName: string;
  meKd: number;
  opponentKd: number;
  meWins: number;
  opponentWins: number;
  meWinrate: number;
  opponentWinrate: number;
  meTopRank: string | null;
  opponentTopRank: string | null;
  scoreMe: number;
  scoreOpponent: number;
  statsPrivate: boolean;
  createdAt: string;
}

export interface CloudUserSummary {
  id: string;
  email: string | null;
}
