use postflop_solver::*;
use serde::{Deserialize, Serialize};
use std::cell::RefCell;
use std::collections::HashMap;

thread_local! {
    static LAST_RESULT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

const RANK_CHARS: [char; 13] = [
    '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A',
];

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
struct ActionLineItem {
    kind: String, // "check" | "bet" | "raise" | "all_in" | "call"
    amount_tenths: Option<i32>,
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
struct ExploitParams {
    /// Positive = Villain over-folds facing bets; negative = calls wider (e.g. +0.16 Nit, -0.22 Station)
    fold_bias: Option<f32>,
    /// Scales Villain's bluff/semi-bluff bet frequency on low-equity hands (e.g. 0.36 Nit, 1.36 LAG)
    bluff_freq_scale: Option<f32>,
    /// Scales Villain's overall opening bet frequency when checked to (e.g. 0.7 passive, 1.25 LAG)
    aggression_scale: Option<f32>,
    /// Explicit target fold percentage (0..100) for Villain facing Hero's bet/raise (overrides fold_bias)
    lock_fold_pct: Option<f32>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SolveRequest {
    street: String, // "river" | "turn" | "flop"
    oop_range: String,
    ip_range: String,
    flop: String,                  // e.g. "AdJh7h"
    turn: Option<String>,          // e.g. Some("3c") for turn/river, None for flop
    river: Option<String>,         // e.g. Some("2h") for river, None for turn/flop
    starting_pot_tenths: i32,      // pot BEFORE any current-street facing bet, in 0.1 BB
    effective_stack_tenths: i32,   // effective stack at start of street, in 0.1 BB
    hero_is_ip: bool,
    hero_hand: String,             // e.g. "Ah9c"
    facing_bet_tenths: i32,        // 0 if checked to Hero, >0 if Hero faces a bet (fallback if no actionLine)
    action_line: Option<Vec<ActionLineItem>>,
    rake_rate: Option<f32>,        // e.g. 0.05 for 5%
    rake_cap_tenths: Option<f32>,
    max_iterations: Option<u32>,
    target_exploitability_pct: Option<f32>,
    solve_mode: Option<String>,    // "gto" | "exploit"
    exploit_params: Option<ExploitParams>,
    include_range_summary: Option<bool>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SolverActionOut {
    action: String,
    kind: String, // "fold" | "check" | "call" | "bet" | "raise" | "all_in"
    amount_bb: f32,
    prob_pct: f32,
    ev_bb: f32,
    #[serde(skip_serializing_if = "Option::is_none")]
    gto_prob_pct: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    villain_fold_pct: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    villain_call_pct: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    villain_raise_pct: Option<f32>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct RangeClassStrategy {
    hand_class: String,
    combos: f32,
    ev_bb: f32,
    fold_pct: f32,
    check_pct: f32,
    call_pct: f32,
    bet_pct: f32,
    raise_pct: f32,
    all_in_pct: f32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SolveResponse {
    ok: boolean_compat,
    error: Option<String>,
    street: String,
    solve_mode: String,
    exploitability_pct: f32,
    mem_mb: f32,
    hero_equity_pct: f32,
    hero_eqr: f32,
    villain_combos: usize,
    locked_node_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    baseline_gto_ev_bb: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    exploit_gain_bb: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    gto_best_kind: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    gto_best_amount_bb: Option<f32>,
    actions: Vec<SolverActionOut>,
    #[serde(skip_serializing_if = "Option::is_none")]
    range_summary: Option<Vec<RangeClassStrategy>>,
}

#[allow(non_camel_case_types)]
type boolean_compat = bool;

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[no_mangle]
pub extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() && len > 0 {
        unsafe {
            let _ = Vec::from_raw_parts(ptr, 0, len);
        }
    }
}

#[no_mangle]
pub extern "C" fn get_result_ptr() -> *const u8 {
    LAST_RESULT.with(|cell| cell.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn get_result_len() -> usize {
    LAST_RESULT.with(|cell| cell.borrow().len())
}

fn store_response(resp: &SolveResponse) -> i32 {
    let bytes = serde_json::to_vec(resp).unwrap_or_else(|_| b"{\"ok\":false}".to_vec());
    let len = bytes.len() as i32;
    LAST_RESULT.with(|cell| {
        *cell.borrow_mut() = bytes;
    });
    len
}

fn err_response(msg: impl Into<String>, street: &str) -> SolveResponse {
    SolveResponse {
        ok: false,
        error: Some(msg.into()),
        street: street.to_string(),
        solve_mode: "gto".to_string(),
        exploitability_pct: 0.0,
        mem_mb: 0.0,
        hero_equity_pct: 0.0,
        hero_eqr: 0.0,
        villain_combos: 0,
        locked_node_count: 0,
        baseline_gto_ev_bb: None,
        exploit_gain_bb: None,
        gto_best_kind: None,
        gto_best_amount_bb: None,
        actions: Vec::new(),
        range_summary: None,
    }
}

fn round1(x: f32) -> f32 {
    (x * 10.0).round() / 10.0
}

fn round2(x: f32) -> f32 {
    (x * 100.0).round() / 100.0
}

fn round3(x: f32) -> f32 {
    (x * 1000.0).round() / 1000.0
}

fn find_hand_index(cards: &[(Card, Card)], c1: Card, c2: Card) -> Option<usize> {
    cards
        .iter()
        .position(|&(a, b)| (a == c1 && b == c2) || (a == c2 && b == c1))
}

fn hand_class_from_cards(c1: Card, c2: Card) -> String {
    let r1 = (c1 / 4) as usize;
    let s1 = c1 % 4;
    let r2 = (c2 / 4) as usize;
    let s2 = c2 % 4;
    let (hi, lo) = if r1 >= r2 { (r1, r2) } else { (r2, r1) };
    if hi == lo {
        format!("{}{}", RANK_CHARS[hi], RANK_CHARS[lo])
    } else if s1 == s2 {
        format!("{}{}s", RANK_CHARS[hi], RANK_CHARS[lo])
    } else {
        format!("{}{}o", RANK_CHARS[hi], RANK_CHARS[lo])
    }
}

fn action_to_kind_amount(act: Action, facing_bet_tenths: i32) -> (&'static str, f32) {
    match act {
        Action::Fold => ("fold", 0.0),
        Action::Check => ("check", 0.0),
        Action::Call => ("call", facing_bet_tenths as f32 / 10.0),
        Action::Bet(amt) => ("bet", amt as f32 / 10.0),
        Action::Raise(amt) => ("raise", amt as f32 / 10.0),
        Action::AllIn(amt) => ("all_in", amt as f32 / 10.0),
        Action::None | Action::Chance(_) => ("check", 0.0),
    }
}

fn find_closest_action_for_item(actions: &[Action], item: &ActionLineItem) -> Option<usize> {
    match item.kind.as_str() {
        "check" => actions.iter().position(|a| matches!(a, Action::Check)),
        "call" => actions.iter().position(|a| matches!(a, Action::Call)),
        "fold" => actions.iter().position(|a| matches!(a, Action::Fold)),
        "bet" | "raise" | "all_in" => {
            let target = item.amount_tenths;
            if let Some(t) = target {
                let mut best_idx = None;
                let mut best_diff = i32::MAX;
                for (idx, act) in actions.iter().enumerate() {
                    let amt = match *act {
                        Action::Bet(v) if item.kind == "bet" || item.kind == "all_in" => v,
                        Action::Raise(v) if item.kind == "raise" || item.kind == "all_in" => v,
                        Action::AllIn(v) => v,
                        _ => continue,
                    };
                    let diff = (amt - t).abs();
                    if diff < best_diff {
                        best_diff = diff;
                        best_idx = Some(idx);
                    }
                }
                if best_idx.is_some() {
                    return best_idx;
                }
            }
            // Fallback without exact amount or matching kind
            if item.kind == "all_in" {
                actions
                    .iter()
                    .position(|a| matches!(a, Action::AllIn(_)))
                    .or_else(|| {
                        actions
                            .iter()
                            .enumerate()
                            .filter(|(_, a)| matches!(a, Action::Bet(_) | Action::Raise(_)))
                            .last()
                            .map(|(i, _)| i)
                    })
            } else {
                find_closest_bet_action(actions, target.unwrap_or(0))
            }
        }
        _ => None,
    }
}

fn find_closest_bet_action(actions: &[Action], target_tenths: i32) -> Option<usize> {
    let mut best_idx: Option<usize> = None;
    let mut best_diff = i32::MAX;
    for (idx, act) in actions.iter().enumerate() {
        let amt = match *act {
            Action::Bet(v) | Action::Raise(v) | Action::AllIn(v) => v,
            _ => continue,
        };
        let diff = (amt - target_tenths).abs();
        if diff < best_diff {
            best_diff = diff;
            best_idx = Some(idx);
        }
    }
    best_idx
}

fn build_tree_config(
    street: &str,
    starting_pot: i32,
    effective_stack: i32,
    rake_rate: f32,
    rake_cap: f32,
    facing_bet_tenths: i32,
    action_line: Option<&[ActionLineItem]>,
    compact_level: u8,
) -> Result<TreeConfig, String> {
    let is_river = street == "river";
    let is_turn = street == "turn";
    let is_flop = street == "flop";

    let mut bet_pct_list: Vec<String> = if is_river {
        if compact_level >= 1 {
            vec!["50%".into(), "100%".into(), "a".into()]
        } else {
            vec!["33%".into(), "66%".into(), "100%".into(), "a".into()]
        }
    } else if is_turn {
        if compact_level >= 2 {
            vec!["2e".into()]
        } else if compact_level == 1 {
            vec!["66%".into(), "a".into()]
        } else {
            vec!["50%".into(), "100%".into()]
        }
    } else {
        // Flop trees: progressive compaction so HU SRP & 3-bet flops fit cleanly in WASM RAM
        if compact_level >= 2 {
            vec!["e".into()]
        } else if compact_level == 1 {
            vec!["50%".into()]
        } else {
            vec!["50%".into(), "a".into()]
        }
    };

    let has_raise_in_line = action_line
        .map(|l| l.iter().any(|i| i.kind == "raise"))
        .unwrap_or(false);

    let mut raise_list: Vec<String> = if is_flop && compact_level >= 1 && !has_raise_in_line {
        Vec::new()
    } else if is_turn && compact_level >= 2 && !has_raise_in_line {
        Vec::new()
    } else {
        vec!["2.5x".into()]
    };

    // Inject exact bet/raise sizes from action_line (or facing_bet_tenths) so navigation aligns tightly
    if let Some(line) = action_line {
        let mut pot_sim = starting_pot as f32;
        let mut prev_bet = 0.0f32;
        for item in line {
            let amt = item.amount_tenths.unwrap_or(0) as f32;
            if item.kind == "bet" && amt > 0.0 {
                let pct = ((amt / pot_sim.max(1.0)) * 100.0).round().clamp(10.0, 300.0) as i32;
                let tok = format!("{pct}%");
                if !bet_pct_list.contains(&tok) {
                    if (is_turn || is_flop) && !bet_pct_list.is_empty() {
                        bet_pct_list[0] = tok;
                    } else {
                        bet_pct_list.insert(0, tok);
                    }
                }
                prev_bet = amt;
                pot_sim += amt;
            } else if item.kind == "raise" && amt > 0.0 && prev_bet > 0.0 {
                // In Action::Raise(total_bet), compute multiplier vs previous bet
                let mult = (amt / prev_bet.max(1.0)).clamp(2.0, 6.0);
                let tok = format!("{mult:.1}x");
                if !raise_list.contains(&tok) && raise_list.len() < (if is_river { 2 } else { 1 }) {
                    raise_list.push(tok);
                } else if !raise_list.contains(&tok) && !raise_list.is_empty() {
                    raise_list[0] = tok;
                } else if raise_list.is_empty() {
                    raise_list.push(tok);
                }
                pot_sim += amt;
                prev_bet = amt;
            }
        }
    } else if facing_bet_tenths > 0 {
        let exact_pct = ((facing_bet_tenths as f32 / starting_pot as f32) * 100.0)
            .round()
            .clamp(10.0, 300.0) as i32;
        let tok = format!("{exact_pct}%");
        if !bet_pct_list.contains(&tok) {
            if (is_turn || is_flop) && !bet_pct_list.is_empty() {
                bet_pct_list[0] = tok;
            } else {
                bet_pct_list.insert(0, tok);
            }
        }
    }

    let primary_bet_str = bet_pct_list.join(", ");
    let primary_raise_str = raise_list.join(", ");
    let primary_sizes =
        BetSizeOptions::try_from((primary_bet_str.as_str(), primary_raise_str.as_str()))
            .map_err(|e| format!("Invalid bet sizes: {e}"))?;
    let turn_followup = if is_flop && compact_level >= 2 {
        BetSizeOptions::try_from(("2e", ""))
    } else if is_flop && compact_level == 1 {
        BetSizeOptions::try_from(("75%", ""))
    } else {
        BetSizeOptions::try_from(("66%, a", "2.5x"))
    }
    .map_err(|e| format!("Invalid turn followup sizes: {e}"))?;

    let river_followup = if (is_flop || is_turn) && compact_level >= 2 {
        BetSizeOptions::try_from(("a", ""))
    } else if is_flop && compact_level == 1 {
        BetSizeOptions::try_from(("75%", ""))
    } else {
        BetSizeOptions::try_from(("66%, a", "2.5x"))
    }
    .map_err(|e| format!("Invalid river followup sizes: {e}"))?;

    Ok(TreeConfig {
        initial_state: if is_river {
            BoardState::River
        } else if is_turn {
            BoardState::Turn
        } else {
            BoardState::Flop
        },
        starting_pot,
        effective_stack,
        rake_rate: rake_rate.clamp(0.0, 0.15) as f64,
        rake_cap: rake_cap.max(0.0) as f64,
        flop_bet_sizes: [primary_sizes.clone(), primary_sizes.clone()],
        turn_bet_sizes: if is_flop {
            [turn_followup.clone(), turn_followup]
        } else {
            [primary_sizes.clone(), primary_sizes.clone()]
        },
        river_bet_sizes: if is_river {
            [primary_sizes.clone(), primary_sizes]
        } else {
            [river_followup.clone(), river_followup]
        },
        turn_donk_sizes: None,
        river_donk_sizes: None,
        add_allin_threshold: if is_flop && compact_level >= 1 { 0.7 } else { 1.5 },
        force_allin_threshold: 0.15,
        merging_threshold: if is_flop && compact_level >= 1 { 0.15 } else { 0.1 },
    })
}

fn navigate_to_hero_node(
    game: &mut PostFlopGame,
    hero_is_ip: bool,
    facing_bet_tenths: i32,
    action_line: Option<&[ActionLineItem]>,
) -> Result<(), String> {
    game.back_to_root();
    if let Some(line) = action_line {
        if !line.is_empty() {
            for item in line {
                if game.is_terminal_node() || game.is_chance_node() {
                    return Err("Action line reached terminal/chance node early".into());
                }
                let actions = game.available_actions();
                let idx = find_closest_action_for_item(&actions, item)
                    .ok_or_else(|| format!("No matching action for '{}'", item.kind))?;
                game.play(idx);
            }
            let expected_player = if hero_is_ip { 1 } else { 0 };
            if !game.is_terminal_node()
                && !game.is_chance_node()
                && game.current_player() == expected_player
            {
                return Ok(());
            }
            return Err("Action line did not land on Hero decision node".into());
        }
    }

    if facing_bet_tenths <= 0 {
        if hero_is_ip {
            // OOP checks -> IP acts
            game.play(0);
        }
    } else if !hero_is_ip {
        // OOP checks -> IP bets -> OOP faces bet
        game.play(0);
        let ip_actions = game.available_actions();
        let best_bet_idx = find_closest_bet_action(&ip_actions, facing_bet_tenths)
            .ok_or_else(|| "No matching bet action for IP".to_string())?;
        game.play(best_bet_idx);
    } else {
        // OOP bets -> IP faces bet
        let oop_actions = game.available_actions();
        let best_bet_idx = find_closest_bet_action(&oop_actions, facing_bet_tenths)
            .ok_or_else(|| "No matching bet action for OOP".to_string())?;
        game.play(best_bet_idx);
    }
    Ok(())
}

/// Computes a combo-aware locked strategy for a Villain decision node by shifting the
/// GTO equilibrium frequencies toward the requested leak parameters:
/// - Facing a bet/raise: increases/decreases folding, protecting strong equity combos first.
/// - Acting first (no fold option): scales low-equity bluff frequency and overall bet frequency.
fn compute_locked_villain_strategy(
    actions: &[Action],
    gto_strat: &[f32],
    weights: &[f32],
    equities: Option<&[f32]>,
    pot_before_action: f32,
    exploit: &ExploitParams,
    num_hands: usize,
) -> Option<Vec<f32>> {
    let num_actions = actions.len();
    if num_actions < 2 || num_hands == 0 || gto_strat.len() != num_actions * num_hands {
        return None;
    }

    let fold_idx = actions.iter().position(|a| matches!(a, Action::Fold));
    let check_idx = actions.iter().position(|a| matches!(a, Action::Check));
    let call_idx = actions.iter().position(|a| matches!(a, Action::Call));

    let fold_bias = exploit.fold_bias.unwrap_or(0.0).clamp(-0.45, 0.45);
    let bluff_scale = exploit.bluff_freq_scale.unwrap_or(1.0).clamp(0.1, 2.5);
    let agg_scale = exploit.aggression_scale.unwrap_or(1.0).clamp(0.2, 2.0);
    let lock_fold_pct = exploit.lock_fold_pct.map(|p| (p / 100.0).clamp(0.0, 0.99));

    let mut out = gto_strat.to_vec();
    let mut changed = false;

    if let Some(fi) = fold_idx {
        let wants_fold_lock = lock_fold_pct.is_some() || fold_bias.abs() >= 0.015;
        if !wants_fold_lock {
            return None;
        }

        // Compute weighted average GTO fold frequency across Villain's range
        let mut w_sum = 0.0f64;
        let mut f_sum = 0.0f64;
        for h in 0..num_hands {
            let w = weights[h].max(0.0) as f64;
            if w > 0.0 {
                w_sum += w;
                f_sum += w * gto_strat[fi * num_hands + h].max(0.0) as f64;
            }
        }
        if w_sum <= 1e-6 {
            return None;
        }
        let avg_fold = (f_sum / w_sum) as f32;

        // Compute size-scaled fold target when using fold_bias (instead of explicit override)
        let target_fold = if let Some(explicit) = lock_fold_pct {
            explicit
        } else {
            let size_scale = (avg_fold / 0.45).clamp(0.5, 1.15);
            let _ = pot_before_action;
            (avg_fold + fold_bias * size_scale).clamp(0.01, 0.97)
        };
        let delta = target_fold - avg_fold;
        if delta.abs() < 0.005 {
            return None;
        }

        // Compute combo-level vulnerability weight so weak hands fold first & strong hands stay sticky
        let mut cap_sum = 0.0f64;
        let mut vuln = vec![1.0f32; num_hands];
        for h in 0..num_hands {
            let eq = equities.map(|e| e[h].clamp(0.0, 1.0)).unwrap_or(0.5);
            let f_h = gto_strat[fi * num_hands + h].clamp(0.0, 1.0);
            let w = weights[h].max(0.0);
            let room = if delta > 0.0 { 1.0 - f_h } else { f_h };
            // When forcing MORE folds: weak-equity hands shift sharply, nuts (>= 0.85 eq) stay protected
            // When forcing FEWER folds: medium/strong hands stop folding first, pure air slightly less
            let pref = if delta > 0.0 {
                let protect = if lock_fold_pct.is_some() { 0.15 } else { 0.05 };
                ((1.0 - eq).powf(1.6) + protect).min(1.0)
            } else {
                (eq.powf(0.85) + 0.25).min(1.0)
            };
            vuln[h] = room * pref;
            cap_sum += (w * vuln[h]) as f64;
        }

        if cap_sum <= 1e-6 {
            return None;
        }
        // Solve scale factor k such that sum(w * clamp(k * vuln, 0, room)) ≈ delta * w_sum
        let desired_mass = delta as f64 * w_sum;
        let k = (desired_mass.abs() / cap_sum).clamp(0.0, 3.0) as f32;

        for h in 0..num_hands {
            let old_f = gto_strat[fi * num_hands + h].clamp(0.0, 1.0);
            let shift = if delta > 0.0 {
                (k * vuln[h]).min(1.0 - old_f)
            } else {
                -(k * vuln[h]).min(old_f)
            };
            let new_f = (old_f + shift).clamp(0.0, 1.0);
            let cont_old = (1.0 - old_f).max(0.0);
            let cont_new = (1.0 - new_f).max(0.0);
            out[fi * num_hands + h] = new_f;

            if cont_new <= 1e-6 {
                for a in 0..num_actions {
                    if a != fi {
                        out[a * num_hands + h] = 0.0;
                    }
                }
            } else if cont_old > 1e-6 {
                let ratio = cont_new / cont_old;
                for a in 0..num_actions {
                    if a != fi {
                        out[a * num_hands + h] = gto_strat[a * num_hands + h].max(0.0) * ratio;
                    }
                }
            } else if let Some(ci) = call_idx {
                out[ci * num_hands + h] = cont_new;
                for a in 0..num_actions {
                    if a != fi && a != ci {
                        out[a * num_hands + h] = 0.0;
                    }
                }
            }
            if (new_f - old_f).abs() > 1e-3 {
                changed = true;
            }
        }
    } else if let Some(ci) = check_idx {
        // Villain checked-to / acting first: adjust bluff & aggression tendencies
        if (bluff_scale - 1.0).abs() < 0.05 && (agg_scale - 1.0).abs() < 0.05 {
            return None;
        }
        for h in 0..num_hands {
            let eq = equities.map(|e| e[h].clamp(0.0, 1.0)).unwrap_or(0.5);
            let mult = if eq < 0.38 {
                bluff_scale * agg_scale
            } else if eq < 0.65 {
                agg_scale
            } else {
                // Keep strong value hands largely intact
                (0.75 + 0.25 * agg_scale).clamp(0.6, 1.25)
            };
            let mut bet_sum = 0.0f32;
            for a in 0..num_actions {
                if a != ci {
                    let old_p = gto_strat[a * num_hands + h].max(0.0);
                    let scaled = old_p * mult;
                    out[a * num_hands + h] = scaled;
                    bet_sum += scaled;
                }
            }
            if bet_sum > 1.0 {
                let norm = 1.0 / bet_sum;
                for a in 0..num_actions {
                    if a != ci {
                        out[a * num_hands + h] *= norm;
                    }
                }
                out[ci * num_hands + h] = 0.0;
            } else {
                out[ci * num_hands + h] = (1.0 - bet_sum).max(0.0);
            }
            if (out[ci * num_hands + h] - gto_strat[ci * num_hands + h]).abs() > 1e-3 {
                changed = true;
            }
        }
    }

    if changed {
        Some(out)
    } else {
        None
    }
}

struct CapturedLock {
    history: Vec<usize>,
    strategy: Vec<f32>,
}

/// Traverses active-street Villain decision nodes reachable from `root_history`
/// (bounded by depth and node count so Turn/Flop solves stay fast inside WASM).
fn collect_villain_locks(
    game_gto: &mut PostFlopGame,
    root_history: &[usize],
    villain: usize,
    is_flop: bool,
    starting_pot: f32,
    exploit: &ExploitParams,
) -> Vec<CapturedLock> {
    let mut locks = Vec::new();
    let max_depth = if is_flop { 2 } else { 3 };
    let max_nodes = if is_flop { 10 } else { 28 };
    let mut stack: Vec<(Vec<usize>, usize)> = vec![(root_history.to_vec(), 0)];

    while let Some((hist, depth)) = stack.pop() {
        if locks.len() >= max_nodes {
            break;
        }
        game_gto.apply_history(&hist);
        if game_gto.is_terminal_node() || game_gto.is_chance_node() {
            continue;
        }
        let cur_player = game_gto.current_player();
        let actions = game_gto.available_actions();

        if cur_player == villain {
            game_gto.cache_normalized_weights();
            let num_hands = game_gto.private_cards(villain).len();
            let weights = game_gto.normalized_weights(villain).to_vec();
            let gto_strat = game_gto.strategy();
            // Skip flop full-runout equity loops per child node for speed; river/turn are fast
            let eq_opt = if is_flop {
                None
            } else {
                Some(game_gto.equity(villain))
            };
            if let Some(locked) = compute_locked_villain_strategy(
                &actions,
                &gto_strat,
                &weights,
                eq_opt.as_deref(),
                starting_pot,
                exploit,
                num_hands,
            ) {
                locks.push(CapturedLock {
                    history: hist.clone(),
                    strategy: locked,
                });
            }
        }

        if depth < max_depth {
            for a_idx in 0..actions.len() {
                // Only branch into non-terminal continuations inside the current street
                if matches!(actions[a_idx], Action::Fold) {
                    continue;
                }
                let mut next = hist.clone();
                next.push(a_idx);
                stack.push((next, depth + 1));
            }
        }
    }

    locks
}

fn compute_range_summary(
    game: &PostFlopGame,
    player: usize,
    actions: &[Action],
    strat: &[f32],
    ev_detail: &[f32],
    invested_before_node: f32,
) -> Vec<RangeClassStrategy> {
    let cards = game.private_cards(player);
    let weights = game.normalized_weights(player);
    let num_hands = cards.len();

    struct Acc {
        combos: f64,
        ev_sum: f64,
        fold_sum: f64,
        check_sum: f64,
        call_sum: f64,
        bet_sum: f64,
        raise_sum: f64,
        allin_sum: f64,
    }
    let mut map: HashMap<String, Acc> = HashMap::new();

    for h in 0..num_hands {
        let w = weights[h].max(0.0) as f64;
        if w <= 1e-6 {
            continue;
        }
        let hc = hand_class_from_cards(cards[h].0, cards[h].1);
        let entry = map.entry(hc).or_insert(Acc {
            combos: 0.0,
            ev_sum: 0.0,
            fold_sum: 0.0,
            check_sum: 0.0,
            call_sum: 0.0,
            bet_sum: 0.0,
            raise_sum: 0.0,
            allin_sum: 0.0,
        });
        entry.combos += w;

        let mut hand_ev = 0.0f64;
        for (a_idx, act) in actions.iter().enumerate() {
            let p = strat[a_idx * num_hands + h].max(0.0) as f64;
            let raw_ev = ev_detail[a_idx * num_hands + h] as f64 / 10.0 + invested_before_node as f64;
            hand_ev += p * raw_ev;
            match *act {
                Action::Fold => entry.fold_sum += w * p,
                Action::Check => entry.check_sum += w * p,
                Action::Call => entry.call_sum += w * p,
                Action::Bet(_) => entry.bet_sum += w * p,
                Action::Raise(_) => entry.raise_sum += w * p,
                Action::AllIn(_) => entry.allin_sum += w * p,
                Action::None | Action::Chance(_) => {}
            }
        }
        entry.ev_sum += w * hand_ev;
    }

    let mut out: Vec<RangeClassStrategy> = map
        .into_iter()
        .map(|(hand_class, acc)| {
            let denom = acc.combos.max(1e-6);
            RangeClassStrategy {
                hand_class,
                combos: round2(acc.combos as f32),
                ev_bb: round2((acc.ev_sum / denom) as f32),
                fold_pct: round1(((acc.fold_sum / denom) * 100.0) as f32),
                check_pct: round1(((acc.check_sum / denom) * 100.0) as f32),
                call_pct: round1(((acc.call_sum / denom) * 100.0) as f32),
                bet_pct: round1(((acc.bet_sum / denom) * 100.0) as f32),
                raise_pct: round1(((acc.raise_sum / denom) * 100.0) as f32),
                all_in_pct: round1(((acc.allin_sum / denom) * 100.0) as f32),
            }
        })
        .collect();

    out.sort_by(|a, b| a.hand_class.cmp(&b.hand_class));
    out
}

fn solve_internal(req: SolveRequest) -> SolveResponse {
    let is_river = req.street == "river";
    let is_turn = req.street == "turn";
    let is_flop = req.street == "flop";
    if !is_river && !is_turn && !is_flop {
        return err_response(
            "WASM CFR solver supports river, turn, and flop streets only",
            &req.street,
        );
    }

    if !req.flop.is_ascii() || req.flop.len() != 6 {
        return err_response(
            "Invalid flop: expected 6 ASCII characters (e.g. AdJh7h)",
            &req.street,
        );
    }
    if (is_turn || is_river) && req.turn.as_deref().map(|t| t.len()).unwrap_or(0) != 2 {
        return err_response(
            "Invalid turn: expected 2 ASCII characters (e.g. 3c)",
            &req.street,
        );
    }
    if !req.hero_hand.is_ascii() || req.hero_hand.len() != 4 {
        return err_response(
            "Invalid hero hand: expected 4 ASCII characters (e.g. Ah9c)",
            &req.street,
        );
    }

    let flop = match flop_from_str(&req.flop) {
        Ok(f) => f,
        Err(e) => return err_response(format!("Invalid flop: {e}"), &req.street),
    };
    let turn = if is_turn || is_river {
        match req.turn.as_deref() {
            Some(t) if t.is_ascii() && t.len() == 2 => match card_from_str(t) {
                Ok(c) => c,
                Err(e) => return err_response(format!("Invalid turn: {e}"), &req.street),
            },
            _ => return err_response("Invalid or missing turn card", &req.street),
        }
    } else {
        NOT_DEALT
    };
    let river = if is_river {
        match req.river.as_deref() {
            Some(r) if r.is_ascii() && r.len() == 2 => match card_from_str(r) {
                Ok(c) => c,
                Err(e) => return err_response(format!("Invalid river card: {e}"), &req.street),
            },
            _ => return err_response("Invalid or missing river card", &req.street),
        }
    } else {
        NOT_DEALT
    };

    let hero_c1 = match card_from_str(&req.hero_hand[0..2]) {
        Ok(c) => c,
        Err(e) => return err_response(format!("Invalid hero card 1: {e}"), &req.street),
    };
    let hero_c2 = match card_from_str(&req.hero_hand[2..4]) {
        Ok(c) => c,
        Err(e) => return err_response(format!("Invalid hero card 2: {e}"), &req.street),
    };
    if hero_c1 == hero_c2 {
        return err_response("Invalid hero hand: duplicate cards", &req.street);
    }

    // Verify no card collisions across hero hand and board
    let mut seen_cards = vec![hero_c1, hero_c2, flop[0], flop[1], flop[2]];
    if is_turn || is_river {
        seen_cards.push(turn);
    }
    if is_river {
        seen_cards.push(river);
    }
    seen_cards.sort_unstable();
    let before_dedup = seen_cards.len();
    seen_cards.dedup();
    if seen_cards.len() != before_dedup {
        return err_response("Duplicate card across hero hand and board", &req.street);
    }

    if req.oop_range.trim().is_empty() {
        return err_response("OOP range must not be empty", &req.street);
    }
    if req.ip_range.trim().is_empty() {
        return err_response("IP range must not be empty", &req.street);
    }

    let mut oop_range: Range = match req.oop_range.parse() {
        Ok(r) => r,
        Err(e) => return err_response(format!("Invalid OOP range: {e}"), &req.street),
    };
    let mut ip_range: Range = match req.ip_range.parse() {
        Ok(r) => r,
        Err(e) => return err_response(format!("Invalid IP range: {e}"), &req.street),
    };

    if oop_range.is_empty() {
        return err_response("Parsed OOP range is empty", &req.street);
    }
    if ip_range.is_empty() {
        return err_response("Parsed IP range is empty", &req.street);
    }

    // Guarantee Hero's concrete 2-card hand is always included with non-zero weight
    if req.hero_is_ip {
        if ip_range.get_weight_by_cards(hero_c1, hero_c2) <= 0.0 {
            ip_range.set_weight_by_cards(hero_c1, hero_c2, 1.0);
        }
    } else if oop_range.get_weight_by_cards(hero_c1, hero_c2) <= 0.0 {
        oop_range.set_weight_by_cards(hero_c1, hero_c2, 1.0);
    }

    if req.starting_pot_tenths <= 0 {
        return err_response("startingPotTenths must be positive", &req.street);
    }
    if req.effective_stack_tenths <= 0 {
        return err_response("effectiveStackTenths must be positive", &req.street);
    }
    if req.facing_bet_tenths < 0 {
        return err_response("facingBetTenths must be non-negative", &req.street);
    }

    let rake_rate = req.rake_rate.unwrap_or(0.0);
    let rake_cap = req.rake_cap_tenths.unwrap_or(0.0);
    if !rake_rate.is_finite() || !rake_cap.is_finite() {
        return err_response("Rake parameters must be finite", &req.street);
    }

    let starting_pot = req.starting_pot_tenths.max(10);
    let effective_stack = req.effective_stack_tenths.max(10);
    let solve_mode = match req.solve_mode.as_deref() {
        Some("exploit") => "exploit",
        _ => "gto",
    };

    let card_config = CardConfig {
        range: [oop_range, ip_range],
        flop,
        turn,
        river,
    };

    let use_compression = !is_river;
    let mem_cap = if is_flop {
        120 * 1024 * 1024
    } else {
        64 * 1024 * 1024
    };

    let start_compact: u8 = if is_flop { 1 } else { 0 };
    let max_compact: u8 = if is_river { 0 } else { 2 };
    let mut chosen: Option<(TreeConfig, PostFlopGame, u64)> = None;
    let mut last_mem_mb = 0.0f64;

    for level in start_compact..=max_compact {
        let tc = match build_tree_config(
            &req.street,
            starting_pot,
            effective_stack,
            rake_rate,
            rake_cap,
            req.facing_bet_tenths,
            req.action_line.as_deref(),
            level,
        ) {
            Ok(tc) => tc,
            Err(e) => return err_response(e, &req.street),
        };
        let action_tree = match ActionTree::new(tc.clone()) {
            Ok(t) => t,
            Err(e) => return err_response(format!("ActionTree error: {e}"), &req.street),
        };
        let candidate = match PostFlopGame::with_config(card_config.clone(), action_tree) {
            Ok(g) => g,
            Err(e) => return err_response(format!("PostFlopGame error: {e}"), &req.street),
        };
        let (mem_f32, mem_i16) = candidate.memory_usage();
        let mem_bytes = if use_compression { mem_i16 } else { mem_f32 };
        last_mem_mb = mem_bytes as f64 / (1024.0 * 1024.0);
        if mem_bytes <= mem_cap {
            chosen = Some((tc, candidate, mem_bytes));
            break;
        }
    }

    let (tree_config, mut game, mem_bytes) = match chosen {
        Some(c) => c,
        None => {
            return err_response(
                format!(
                    "Game tree ({:.1} MB) exceeds {} MB browser memory budget",
                    last_mem_mb,
                    mem_cap / (1024 * 1024)
                ),
                &req.street,
            )
        }
    };

    game.allocate_memory(use_compression);

    let default_iters = if is_river {
        280
    } else if is_turn {
        65
    } else {
        36
    };
    let max_iters = req
        .max_iterations
        .unwrap_or(default_iters)
        .clamp(1, if is_river { 500 } else if is_turn { 100 } else { 60 });
    let target_pct = req
        .target_exploitability_pct
        .unwrap_or(if is_river { 0.25 } else if is_turn { 0.9 } else { 2.0 })
        .clamp(0.05, 10.0)
        / 100.0;
    let target_expl = starting_pot as f32 * target_pct;

    let mut expl = solve(&mut game, max_iters, target_expl, false);

    // Align to Hero's exact decision node
    if let Err(e) = navigate_to_hero_node(
        &mut game,
        req.hero_is_ip,
        req.facing_bet_tenths,
        req.action_line.as_deref(),
    ) {
        return err_response(e, &req.street);
    }

    let player = if req.hero_is_ip { 1 } else { 0 };
    let villain = player ^ 1;
    if game.is_terminal_node() || game.is_chance_node() || game.current_player() != player {
        return err_response("Could not align solver node to Hero decision", &req.street);
    }

    let hero_history = game.history().to_vec();
    let cards = game.private_cards(player).to_vec();
    let hand_idx = match find_hand_index(&cards, hero_c1, hero_c2) {
        Some(i) => i,
        None => return err_response("Hero hand missing after card removal", &req.street),
    };
    let num_hands = cards.len();

    // Capture baseline GTO metrics if running two-pass Exploit mode
    let mut gto_probs_by_action: Option<Vec<f32>> = None;
    let mut baseline_gto_ev_bb: Option<f32> = None;
    let mut gto_best_kind: Option<String> = None;
    let mut gto_best_amount_bb: Option<f32> = None;
    let mut gto_best_action_idx: Option<usize> = None;
    let mut locked_node_count = 0usize;

    if solve_mode == "exploit" {
        if let Some(ref exploit_params) = req.exploit_params {
            game.cache_normalized_weights();
            let gto_actions = game.available_actions();
            let gto_strat = game.strategy();
            let gto_ev_detail = game.expected_values_detail(player);
            let invested_before = game.total_bet_amount()[player] as f32 / 10.0;

            let mut probs = Vec::with_capacity(gto_actions.len());
            let mut best_idx = 0usize;
            let mut best_ev = f32::NEG_INFINITY;
            for (a_idx, _) in gto_actions.iter().enumerate() {
                let p = round1(gto_strat[a_idx * num_hands + hand_idx] * 100.0);
                let ev = gto_ev_detail[a_idx * num_hands + hand_idx] / 10.0 + invested_before;
                probs.push(p);
                if ev > best_ev {
                    best_ev = ev;
                    best_idx = a_idx;
                }
            }
            let (gk, ga) = action_to_kind_amount(gto_actions[best_idx], req.facing_bet_tenths);
            gto_probs_by_action = Some(probs);
            baseline_gto_ev_bb = Some(round2(best_ev));
            gto_best_kind = Some(gk.to_string());
            gto_best_amount_bb = Some(round1(ga));
            gto_best_action_idx = Some(best_idx);

            let locks = collect_villain_locks(
                &mut game,
                &hero_history,
                villain,
                is_flop,
                starting_pot as f32 / 10.0,
                exploit_params,
            );
            locked_node_count = locks.len();

            if !locks.is_empty() {
                let action_tree2 = match ActionTree::new(tree_config) {
                    Ok(t) => t,
                    Err(e) => return err_response(format!("ActionTree error: {e}"), &req.street),
                };
                let mut exp_game = match PostFlopGame::with_config(card_config, action_tree2) {
                    Ok(g) => g,
                    Err(e) => return err_response(format!("PostFlopGame error: {e}"), &req.street),
                };
                exp_game.allocate_memory(use_compression);
                for lock in locks {
                    exp_game.apply_history(&lock.history);
                    if !exp_game.is_terminal_node()
                        && !exp_game.is_chance_node()
                        && exp_game.current_player() == villain
                    {
                        exp_game.lock_current_strategy(&lock.strategy);
                    }
                }
                exp_game.back_to_root();
                expl = solve(&mut exp_game, max_iters, target_expl, false);
                exp_game.apply_history(&hero_history);
                game = exp_game;
            }
        }
    }

    game.cache_normalized_weights();
    let actions = game.available_actions();
    let villain_combos = game.private_cards(villain).len();
    let eq_vec = game.equity(player);
    let ev_detail = game.expected_values_detail(player);
    let strat = game.strategy();
    let total_bet_at_node = game.total_bet_amount();
    let invested_before_node = total_bet_at_node[player] as f32 / 10.0;

    let actual_facing_tenths = (total_bet_at_node[villain] - total_bet_at_node[player]).max(0);
    let eff_facing_tenths = if actual_facing_tenths > 0 {
        actual_facing_tenths
    } else {
        req.facing_bet_tenths
    };

    // Determine Hero best action EV at this node
    let mut best_node_ev = f32::NEG_INFINITY;
    let mut out_actions = Vec::with_capacity(actions.len());
    for (a_idx, act) in actions.iter().enumerate() {
        let prob_pct = round1(strat[a_idx * num_hands + hand_idx] * 100.0);
        let raw_ev_bb = ev_detail[a_idx * num_hands + hand_idx] / 10.0;
        let node_ev_bb = round2(raw_ev_bb + invested_before_node);
        if node_ev_bb > best_node_ev {
            best_node_ev = node_ev_bb;
        }
        let (kind, amount_bb) = action_to_kind_amount(*act, eff_facing_tenths);
        let gto_prob_pct = gto_probs_by_action
            .as_ref()
            .and_then(|v| v.get(a_idx).copied());

        // Compute exact card-removal-aware Villain response frequencies for Hero Bet/Raise/All-In
        let (v_fold, v_call, v_raise) = if matches!(act, Action::Bet(_) | Action::Raise(_) | Action::AllIn(_)) {
            let mut next_hist = hero_history.clone();
            next_hist.push(a_idx);
            game.apply_history(&next_hist);
            let res = if !game.is_terminal_node()
                && !game.is_chance_node()
                && game.current_player() == villain
            {
                game.cache_normalized_weights();
                let vw = game.normalized_weights(villain);
                let vc = game.private_cards(villain);
                let v_actions = game.available_actions();
                let v_strat = game.strategy();
                let vn = vc.len();
                let mut w_tot = 0.0f64;
                let mut f_tot = 0.0f64;
                let mut c_tot = 0.0f64;
                let mut r_tot = 0.0f64;
                for vh in 0..vn {
                    let (vc1, vc2) = vc[vh];
                    // Exclude combos blocked by Hero's concrete cards
                    if vc1 == hero_c1 || vc1 == hero_c2 || vc2 == hero_c1 || vc2 == hero_c2 {
                        continue;
                    }
                    let w = vw[vh].max(0.0) as f64;
                    if w <= 1e-6 {
                        continue;
                    }
                    w_tot += w;
                    for (va_idx, v_act) in v_actions.iter().enumerate() {
                        let p = v_strat[va_idx * vn + vh].max(0.0) as f64;
                        match *v_act {
                            Action::Fold => f_tot += w * p,
                            Action::Call | Action::Check => c_tot += w * p,
                            Action::Raise(_) | Action::AllIn(_) | Action::Bet(_) => r_tot += w * p,
                            Action::None | Action::Chance(_) => {}
                        }
                    }
                }
                if w_tot > 1e-6 {
                    (
                        Some(round1(((f_tot / w_tot) * 100.0) as f32)),
                        Some(round1(((c_tot / w_tot) * 100.0) as f32)),
                        Some(round1(((r_tot / w_tot) * 100.0) as f32)),
                    )
                } else {
                    (None, None, None)
                }
            } else {
                (None, None, None)
            };
            game.apply_history(&hero_history);
            game.cache_normalized_weights();
            res
        } else {
            (None, None, None)
        };

        out_actions.push(SolverActionOut {
            action: format!("{act:?}"),
            kind: kind.to_string(),
            amount_bb: round1(amount_bb),
            prob_pct,
            ev_bb: node_ev_bb,
            gto_prob_pct,
            villain_fold_pct: v_fold,
            villain_call_pct: v_call,
            villain_raise_pct: v_raise,
        });
    }

    // Exact exploit gain: how much EV Hero's best action in the locked game gains over GTO's old best action
    let exploit_gain_bb = gto_best_action_idx.and_then(|gidx| {
        if locked_node_count == 0 {
            return None;
        }
        out_actions.get(gidx).map(|gto_opt| {
            round2((best_node_ev - gto_opt.ev_bb).max(0.0))
        })
    });

    // True Equity Realization: Hero node EV relative to raw equity share of the pot at this node
    let pot_at_node_bb = (starting_pot as f32 + total_bet_at_node[0] as f32 + total_bet_at_node[1] as f32) / 10.0;
    let hero_eq = eq_vec[hand_idx].clamp(0.0, 1.0);
    let raw_eq_share_bb = hero_eq * pot_at_node_bb;
    let hero_eqr = if raw_eq_share_bb >= 0.5 && best_node_ev.is_finite() {
        round2((best_node_ev / raw_eq_share_bb).clamp(0.0, 3.0))
    } else {
        0.0
    };

    let range_summary = if req.include_range_summary.unwrap_or(false) {
        Some(compute_range_summary(
            &game,
            player,
            &actions,
            &strat,
            &ev_detail,
            invested_before_node,
        ))
    } else {
        None
    };

    SolveResponse {
        ok: true,
        error: None,
        street: req.street,
        solve_mode: solve_mode.to_string(),
        exploitability_pct: round3((expl / starting_pot as f32) * 100.0),
        mem_mb: round2(mem_bytes as f32 / (1024.0 * 1024.0)),
        hero_equity_pct: round1(hero_eq * 100.0),
        hero_eqr,
        villain_combos,
        locked_node_count,
        baseline_gto_ev_bb,
        exploit_gain_bb,
        gto_best_kind,
        gto_best_amount_bb,
        actions: out_actions,
        range_summary,
    }
}

#[no_mangle]
pub extern "C" fn solve_spot(ptr: *const u8, len: usize) -> i32 {
    if ptr.is_null() || len == 0 {
        return store_response(&err_response("Empty request payload", "unknown"));
    }
    let slice = unsafe { std::slice::from_raw_parts(ptr, len) };
    let req: SolveRequest = match serde_json::from_slice(slice) {
        Ok(r) => r,
        Err(e) => {
            return store_response(&err_response(
                format!("JSON parse error: {e}"),
                "unknown",
            ))
        }
    };
    let resp = solve_internal(req);
    store_response(&resp)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn base_river_req() -> SolveRequest {
        SolveRequest {
            street: "river".to_string(),
            oop_range: "TT-22,AQs-A2s,KQs-K9s,QJs-Q9s,JTs,T9s,AQo-A9o,KQo".to_string(),
            ip_range: "AA-22,AKs-A2s,KQs-K8s,QJs-Q9s,JTs,T9s,98s,AKo-A9o,KQo".to_string(),
            flop: "AdJh7h".to_string(),
            turn: Some("3c".to_string()),
            river: Some("2h".to_string()),
            starting_pot_tenths: 180,
            effective_stack_tenths: 600,
            hero_is_ip: false,
            hero_hand: "Ah9c".to_string(),
            facing_bet_tenths: 120,
            action_line: None,
            rake_rate: Some(0.05),
            rake_cap_tenths: Some(30.0),
            max_iterations: Some(120),
            target_exploitability_pct: Some(0.5),
            solve_mode: None,
            exploit_params: None,
            include_range_summary: None,
        }
    }

    #[test]
    fn rejects_invalid_utf8_and_short_hero_hand_without_panicking() {
        let mut req_utf8 = base_river_req();
        req_utf8.hero_hand = "A\u{00e9}Qh".to_string();
        let resp_utf8 = solve_internal(req_utf8);
        assert!(!resp_utf8.ok);
        assert!(resp_utf8.error.is_some());

        let mut req_short = base_river_req();
        req_short.hero_hand = "Ah".to_string();
        let resp_short = solve_internal(req_short);
        assert!(!resp_short.ok);
        assert!(resp_short.error.is_some());
    }

    #[test]
    fn rejects_unparseable_and_empty_ranges() {
        let mut req_bad_oop = base_river_req();
        req_bad_oop.oop_range = "garbage!!".to_string();
        let resp_oop = solve_internal(req_bad_oop);
        assert!(!resp_oop.ok);
        assert!(resp_oop.error.unwrap_or_default().contains("Invalid OOP range"));

        let mut req_empty_ip = base_river_req();
        req_empty_ip.ip_range = "   ".to_string();
        let resp_ip = solve_internal(req_empty_ip);
        assert!(!resp_ip.ok);
    }

    #[test]
    fn aligns_facing_bet_node_for_both_oop_and_ip() {
        let resp_oop = solve_internal(base_river_req());
        assert!(resp_oop.ok, "OOP solve failed: {:?}", resp_oop.error);
        assert!(resp_oop.actions.iter().any(|a| a.kind == "fold"));
        assert!(resp_oop.actions.iter().any(|a| a.kind == "call"));

        let mut req_ip = base_river_req();
        req_ip.hero_is_ip = true;
        let resp_ip = solve_internal(req_ip);
        assert!(resp_ip.ok, "IP solve failed: {:?}", resp_ip.error);
        assert!(resp_ip.actions.iter().any(|a| a.kind == "fold"));
        assert!(resp_ip.actions.iter().any(|a| a.kind == "call"));
    }

    #[test]
    fn supports_action_line_facing_raise_and_hero_already_bet() {
        // OOP checks -> IP bets 66% (12 BB) -> OOP raises 2.5x (30 BB) -> IP faces raise
        let mut req = base_river_req();
        req.hero_is_ip = true;
        req.facing_bet_tenths = 0;
        req.action_line = Some(vec![
            ActionLineItem { kind: "check".into(), amount_tenths: None },
            ActionLineItem { kind: "bet".into(), amount_tenths: Some(120) },
            ActionLineItem { kind: "raise".into(), amount_tenths: Some(300) },
        ]);
        let resp = solve_internal(req);
        assert!(resp.ok, "Facing-raise solve failed: {:?}", resp.error);
        assert!(resp.actions.iter().any(|a| a.kind == "fold"));
        assert!(resp.actions.iter().any(|a| a.kind == "call"));
    }

    #[test]
    fn computes_villain_fold_call_raise_stats_and_range_summary() {
        let mut req = base_river_req();
        req.facing_bet_tenths = 0;
        req.include_range_summary = Some(true);
        let resp = solve_internal(req);
        assert!(resp.ok, "River solve failed: {:?}", resp.error);
        let bet_act = resp.actions.iter().find(|a| a.kind == "bet").expect("bet action");
        let vf = bet_act.villain_fold_pct.expect("villain fold pct");
        let vc = bet_act.villain_call_pct.expect("villain call pct");
        let vr = bet_act.villain_raise_pct.expect("villain raise pct");
        assert!((vf + vc + vr - 100.0).abs() < 1.5, "sum={}", vf + vc + vr);
        assert!(resp.hero_eqr >= 0.0);
        let summary = resp.range_summary.expect("range summary");
        assert!(summary.len() >= 10);
        assert!(summary.iter().any(|s| s.hand_class == "AA" || s.hand_class == "TT"));
    }

    #[test]
    fn node_locked_exploit_mode_exploits_overfolding_villain() {
        // River bluff with 6c5d (air) checked to Hero (OOP)
        let mut req_gto = base_river_req();
        req_gto.flop = "AsKsQh".to_string();
        req_gto.turn = Some("9d".to_string());
        req_gto.river = Some("3s".to_string());
        req_gto.hero_hand = "6c5d".to_string();
        req_gto.hero_is_ip = true;
        req_gto.facing_bet_tenths = 0;
        req_gto.rake_rate = Some(0.0);
        req_gto.rake_cap_tenths = Some(0.0);
        req_gto.max_iterations = Some(160);

        let gto_resp = solve_internal(req_gto);
        assert!(gto_resp.ok, "GTO solve failed: {:?}", gto_resp.error);

        // Lock Villain to fold 85% facing Hero bets -> Hero should massively profit from bluffing
        let mut req_exp = base_river_req();
        req_exp.flop = "AsKsQh".to_string();
        req_exp.turn = Some("9d".to_string());
        req_exp.river = Some("3s".to_string());
        req_exp.hero_hand = "6c5d".to_string();
        req_exp.hero_is_ip = true;
        req_exp.facing_bet_tenths = 0;
        req_exp.rake_rate = Some(0.0);
        req_exp.rake_cap_tenths = Some(0.0);
        req_exp.max_iterations = Some(160);
        req_exp.solve_mode = Some("exploit".to_string());
        req_exp.exploit_params = Some(ExploitParams {
            lock_fold_pct: Some(85.0),
            ..Default::default()
        });

        let exp_resp = solve_internal(req_exp);
        assert!(exp_resp.ok, "Exploit solve failed: {:?}", exp_resp.error);
        assert_eq!(exp_resp.solve_mode, "exploit");
        assert!(exp_resp.locked_node_count >= 1);
        let best_exp_bet = exp_resp
            .actions
            .iter()
            .filter(|a| a.kind == "bet" || a.kind == "all_in")
            .max_by(|a, b| a.ev_bb.partial_cmp(&b.ev_bb).unwrap())
            .expect("bet action");
        assert!(
            best_exp_bet.villain_fold_pct.unwrap_or(0.0) > 60.0,
            "expected high villain fold% vs locked overfolder, got {:?}",
            best_exp_bet.villain_fold_pct
        );
        assert!(best_exp_bet.ev_bb > 5.0, "expected huge bluff EV, got {}", best_exp_bet.ev_bb);
    }

    #[test]
    fn supports_compact_flop_solve_within_memory_budget() {
        let req = SolveRequest {
            street: "flop".to_string(),
            oop_range: "TT-66,AQs-ATs,KQs-KTs,QJs,JTs,T9s,AQo-AJo,KQo".to_string(),
            ip_range: "AA-66,AKs-ATs,KQs-KTs,QJs-QTs,JTs,T9s,98s,AKo-AJo,KQo".to_string(),
            flop: "AsKd7c".to_string(),
            turn: None,
            river: None,
            starting_pot_tenths: 100,
            effective_stack_tenths: 400,
            hero_is_ip: true,
            hero_hand: "AhQc".to_string(),
            facing_bet_tenths: 0,
            action_line: None,
            rake_rate: Some(0.05),
            rake_cap_tenths: Some(30.0),
            max_iterations: Some(36),
            target_exploitability_pct: Some(2.0),
            solve_mode: Some("gto".to_string()),
            exploit_params: None,
            include_range_summary: Some(true),
        };
        let t0 = std::time::Instant::now();
        let resp = solve_internal(req);
        eprintln!(
            "Flop solve ok={} mem={}MB expl={}% time={:?} err={:?}",
            resp.ok,
            resp.mem_mb,
            resp.exploitability_pct,
            t0.elapsed(),
            resp.error
        );
        assert!(resp.ok, "Flop solve failed: {:?}", resp.error);
        assert!(resp.actions.len() >= 2);
        assert!(resp.range_summary.unwrap_or_default().len() >= 5);
    }

    #[test]
    fn alloc_dealloc_and_ffi_roundtrip() {
        let payload = br#"{"street":"river","oopRange":"AA,KK,QQ","ipRange":"AA,KK,QQ","flop":"2c3d4s","turn":"5h","river":"9c","startingPotTenths":100,"effectiveStackTenths":300,"heroIsIp":false,"heroHand":"AsAh","facingBetTenths":0,"maxIterations":60}"#;
        let ptr = alloc(payload.len());
        assert!(!ptr.is_null());
        unsafe {
            std::ptr::copy_nonoverlapping(payload.as_ptr(), ptr, payload.len());
        }
        let out_len = solve_spot(ptr, payload.len());
        dealloc(ptr, payload.len());
        assert!(out_len > 0);
        let res_ptr = get_result_ptr();
        let res_len = get_result_len();
        assert_eq!(out_len as usize, res_len);
        let bytes = unsafe { std::slice::from_raw_parts(res_ptr, res_len) };
        let val: serde_json::Value = serde_json::from_slice(bytes).unwrap();
        assert_eq!(val["ok"], true);
    }

    #[test]
    fn ev_sign_conventions_for_fold_call_and_raise() {
        let mut nut_req = base_river_req();
        nut_req.hero_hand = "AhKh".to_string();
        nut_req.rake_rate = Some(0.0);
        nut_req.rake_cap_tenths = Some(0.0);
        let nut_resp = solve_internal(nut_req);
        assert!(nut_resp.ok);
        let fold_ev = nut_resp.actions.iter().find(|a| a.kind == "fold").unwrap().ev_bb;
        let call_ev = nut_resp.actions.iter().find(|a| a.kind == "call").unwrap().ev_bb;
        let raise_ev = nut_resp
            .actions
            .iter()
            .filter(|a| a.kind == "raise" || a.kind == "all_in")
            .map(|a| a.ev_bb)
            .fold(f32::NEG_INFINITY, f32::max);
        assert!((fold_ev).abs() < 0.05);
        assert!(call_ev > fold_ev + 5.0);
        assert!(raise_ev >= call_ev - 0.5);

        let mut air_req = base_river_req();
        air_req.flop = "AsKsQh".to_string();
        air_req.turn = Some("9d".to_string());
        air_req.river = Some("3s".to_string());
        air_req.hero_hand = "6c5d".to_string();
        air_req.rake_rate = Some(0.0);
        air_req.rake_cap_tenths = Some(0.0);
        let air_resp = solve_internal(air_req);
        assert!(air_resp.ok);
        let air_fold = air_resp.actions.iter().find(|a| a.kind == "fold").unwrap().ev_bb;
        let air_call = air_resp.actions.iter().find(|a| a.kind == "call").unwrap().ev_bb;
        assert!((air_fold).abs() < 0.05);
        assert!(air_fold > air_call);
    }
}
