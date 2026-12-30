use postflop_solver::*;
use serde::{Deserialize, Serialize};
use std::cell::RefCell;

thread_local! {
    static LAST_RESULT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SolveRequest {
    street: String, // "river" | "turn"
    oop_range: String,
    ip_range: String,
    flop: String,          // e.g. "AdJh7h"
    turn: String,          // e.g. "3c"
    river: Option<String>, // e.g. Some("2h") for river, None for turn
    starting_pot_tenths: i32,    // pot BEFORE any current-street facing bet, in 0.1 BB
    effective_stack_tenths: i32, // effective stack at start of street, in 0.1 BB
    hero_is_ip: bool,
    hero_hand: String,           // e.g. "Ah9c"
    facing_bet_tenths: i32,      // 0 if checked to Hero, >0 if Hero faces a bet
    rake_rate: Option<f32>,      // e.g. 0.05 for 5%
    rake_cap_tenths: Option<f32>,
    max_iterations: Option<u32>,
    target_exploitability_pct: Option<f32>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SolverActionOut {
    action: String,
    kind: String, // "fold" | "check" | "call" | "bet" | "raise" | "all_in"
    amount_bb: f32,
    prob_pct: f32,
    ev_bb: f32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SolveResponse {
    ok: bool,
    error: Option<String>,
    street: String,
    exploitability_pct: f32,
    mem_mb: f32,
    hero_equity_pct: f32,
    villain_combos: usize,
    actions: Vec<SolverActionOut>,
}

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
        exploitability_pct: 0.0,
        mem_mb: 0.0,
        hero_equity_pct: 0.0,
        villain_combos: 0,
        actions: Vec::new(),
    }
}

fn find_hand_index(cards: &[(Card, Card)], c1: Card, c2: Card) -> Option<usize> {
    cards
        .iter()
        .position(|&(a, b)| (a == c1 && b == c2) || (a == c2 && b == c1))
}

fn solve_internal(req: SolveRequest) -> SolveResponse {
    let is_river = req.street == "river";
    let is_turn = req.street == "turn";
    if !is_river && !is_turn {
        return err_response("WASM CFR solver supports river and turn streets only", &req.street);
    }

    if !req.flop.is_ascii() || req.flop.len() != 6 {
        return err_response("Invalid flop: expected 6 ASCII characters (e.g. AdJh7h)", &req.street);
    }
    if !req.turn.is_ascii() || req.turn.len() != 2 {
        return err_response("Invalid turn: expected 2 ASCII characters (e.g. 3c)", &req.street);
    }
    if !req.hero_hand.is_ascii() || req.hero_hand.len() != 4 {
        return err_response("Invalid hero hand: expected 4 ASCII characters (e.g. Ah9c)", &req.street);
    }

    let flop = match flop_from_str(&req.flop) {
        Ok(f) => f,
        Err(e) => return err_response(format!("Invalid flop: {e}"), &req.street),
    };
    let turn = match card_from_str(&req.turn) {
        Ok(c) => c,
        Err(e) => return err_response(format!("Invalid turn: {e}"), &req.street),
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
    let mut seen_cards = vec![hero_c1, hero_c2, flop[0], flop[1], flop[2], turn];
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

    // Include the exact facing bet percentage in the tree if Hero faces a bet
    let mut bet_pct_list: Vec<String> = if is_river {
        vec!["33%".into(), "66%".into(), "100%".into(), "a".into()]
    } else {
        vec!["50%".into(), "100%".into()]
    };

    if req.facing_bet_tenths > 0 {
        let exact_pct = ((req.facing_bet_tenths as f32 / starting_pot as f32) * 100.0)
            .round()
            .clamp(10.0, 300.0) as i32;
        let tok = format!("{exact_pct}%");
        if !bet_pct_list.contains(&tok) {
            // Keep turn tree compact (replace closest size if needed)
            if is_turn && bet_pct_list.len() >= 2 {
                bet_pct_list[0] = tok;
            } else {
                bet_pct_list.insert(0, tok);
            }
        }
    }

    let primary_bet_str = bet_pct_list.join(", ");
    let primary_sizes = match BetSizeOptions::try_from((primary_bet_str.as_str(), "2.5x")) {
        Ok(b) => b,
        Err(e) => return err_response(format!("Invalid bet sizes: {e}"), &req.street),
    };
    let river_followup = BetSizeOptions::try_from(("66%, a", "2.5x")).unwrap();

    let tree_config = TreeConfig {
        initial_state: if is_river { BoardState::River } else { BoardState::Turn },
        starting_pot,
        effective_stack,
        rake_rate: rake_rate.clamp(0.0, 0.15) as f64,
        rake_cap: rake_cap.max(0.0) as f64,
        flop_bet_sizes: [primary_sizes.clone(), primary_sizes.clone()],
        turn_bet_sizes: [primary_sizes.clone(), primary_sizes.clone()],
        river_bet_sizes: if is_river {
            [primary_sizes.clone(), primary_sizes]
        } else {
            [river_followup.clone(), river_followup]
        },
        turn_donk_sizes: None,
        river_donk_sizes: None,
        add_allin_threshold: 1.5,
        force_allin_threshold: 0.15,
        merging_threshold: 0.1,
    };

    let card_config = CardConfig {
        range: [oop_range, ip_range],
        flop,
        turn,
        river,
    };

    let action_tree = match ActionTree::new(tree_config) {
        Ok(t) => t,
        Err(e) => return err_response(format!("ActionTree error: {e}"), &req.street),
    };
    let mut game = match PostFlopGame::with_config(card_config, action_tree) {
        Ok(g) => g,
        Err(e) => return err_response(format!("PostFlopGame error: {e}"), &req.street),
    };

    let (mem_f32, mem_i16) = game.memory_usage();
    let use_compression = is_turn;
    let mem_bytes = if use_compression { mem_i16 } else { mem_f32 };
    // Safety cap for browser memory (64 MB max)
    if mem_bytes > 64 * 1024 * 1024 {
        return err_response("Game tree exceeds 64 MB browser memory budget", &req.street);
    }

    game.allocate_memory(use_compression);

    let max_iters = req
        .max_iterations
        .unwrap_or(if is_river { 260 } else { 55 })
        .clamp(1, if is_river { 400 } else { 75 });
    let target_pct = req
        .target_exploitability_pct
        .unwrap_or(if is_river { 0.3 } else { 1.0 })
        .clamp(0.05, 10.0)
        / 100.0;
    let target_expl = starting_pot as f32 * target_pct;

    let expl = solve(&mut game, max_iters, target_expl, false);

    // Navigate game tree to Hero's exact decision node
    if req.facing_bet_tenths <= 0 {
        if req.hero_is_ip {
            // OOP checks -> IP acts
            game.play(0);
        }
        // else OOP acts at root
    } else if !req.hero_is_ip {
        // OOP checks -> IP bets closest size to facing_bet_tenths -> OOP faces bet
        game.play(0);
        let ip_actions = game.available_actions();
        let best_bet_idx = find_closest_bet_action(&ip_actions, req.facing_bet_tenths);
        if let Some(idx) = best_bet_idx {
            game.play(idx);
        } else {
            return err_response("No matching bet action for IP", &req.street);
        }
    } else {
        // OOP bets closest size to facing_bet_tenths -> IP faces bet
        let oop_actions = game.available_actions();
        let best_bet_idx = find_closest_bet_action(&oop_actions, req.facing_bet_tenths);
        if let Some(idx) = best_bet_idx {
            game.play(idx);
        } else {
            return err_response("No matching bet action for OOP", &req.street);
        }
    }

    let player = if req.hero_is_ip { 1 } else { 0 };
    if game.is_terminal_node() || game.is_chance_node() || game.current_player() != player {
        return err_response("Could not align solver node to Hero decision", &req.street);
    }

    game.cache_normalized_weights();
    let actions = game.available_actions();
    let cards = game.private_cards(player);
    let villain_combos = game.private_cards(player ^ 1).len();
    let hand_idx = match find_hand_index(cards, hero_c1, hero_c2) {
        Some(i) => i,
        None => return err_response("Hero hand missing after card removal", &req.street),
    };
    let num_hands = cards.len();

    let eq_vec = game.equity(player);
    let ev_detail = game.expected_values_detail(player);
    let strat = game.strategy();
    let invested_before_node = game.total_bet_amount()[player] as f32 / 10.0;

    let mut out_actions = Vec::with_capacity(actions.len());
    for (a_idx, act) in actions.iter().enumerate() {
        let prob_pct = (strat[a_idx * num_hands + hand_idx] * 100.0 * 10.0).round() / 10.0;
        let raw_ev_bb = ev_detail[a_idx * num_hands + hand_idx] / 10.0;
        let node_ev_bb = ((raw_ev_bb + invested_before_node) * 100.0).round() / 100.0;

        let (kind, amount_bb) = match *act {
            Action::Fold => ("fold", 0.0),
            Action::Check => ("check", 0.0),
            Action::Call => ("call", req.facing_bet_tenths as f32 / 10.0),
            Action::Bet(amt) => ("bet", amt as f32 / 10.0),
            Action::Raise(amt) => ("raise", amt as f32 / 10.0),
            Action::AllIn(amt) => ("all_in", amt as f32 / 10.0),
            Action::None | Action::Chance(_) => ("check", 0.0),
        };

        out_actions.push(SolverActionOut {
            action: format!("{act:?}"),
            kind: kind.to_string(),
            amount_bb,
            prob_pct,
            ev_bb: node_ev_bb,
        });
    }

    SolveResponse {
        ok: true,
        error: None,
        street: req.street,
        exploitability_pct: ((expl / starting_pot as f32) * 100.0 * 1000.0).round() / 1000.0,
        mem_mb: ((mem_bytes as f32 / (1024.0 * 1024.0)) * 100.0).round() / 100.0,
        hero_equity_pct: (eq_vec[hand_idx] * 100.0 * 10.0).round() / 10.0,
        villain_combos,
        actions: out_actions,
    }
}

fn find_closest_bet_action(actions: &[Action], target_tenths: i32) -> Option<usize> {
    let mut best_idx: Option<usize> = None;
    let mut best_diff = i32::MAX;
    for (idx, act) in actions.iter().enumerate() {
        let amt = match *act {
            Action::Bet(v) | Action::AllIn(v) => v,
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

#[no_mangle]
pub extern "C" fn solve_spot(ptr: *const u8, len: usize) -> i32 {
    if ptr.is_null() || len == 0 {
        return store_response(&err_response("Empty request payload", "unknown"));
    }
    let slice = unsafe { std::slice::from_raw_parts(ptr, len) };
    let req: SolveRequest = match serde_json::from_slice(slice) {
        Ok(r) => r,
        Err(e) => return store_response(&err_response(format!("JSON parse error: {e}"), "unknown")),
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
            turn: "3c".to_string(),
            river: Some("2h".to_string()),
            starting_pot_tenths: 180,
            effective_stack_tenths: 600,
            hero_is_ip: false,
            hero_hand: "Ah9c".to_string(),
            facing_bet_tenths: 120,
            rake_rate: Some(0.05),
            rake_cap_tenths: Some(30.0),
            max_iterations: Some(120),
            target_exploitability_pct: Some(0.5),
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
        // Nut flush facing river bet: raise/call >> fold (~0)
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

        // Air hand (6c5d on As Ks Qh 9d 3s) facing bet: fold (~0) > call
        let mut air_req = base_river_req();
        air_req.flop = "AsKsQh".to_string();
        air_req.turn = "9d".to_string();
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
