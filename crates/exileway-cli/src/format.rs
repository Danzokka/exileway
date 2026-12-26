use serde_json::Value;

/// Whole number with thousands separators.
pub(crate) fn whole(n: f64) -> String {
    let digits = format!("{:.0}", n.abs());
    let mut out = String::new();
    for (i, c) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i).is_multiple_of(3) {
            out.push(',');
        }
        out.push(c);
    }
    if n < -0.5 {
        format!("-{out}")
    } else {
        out
    }
}

/// Whole number with its sign, or a dash when nothing changed.
pub(crate) fn signed(n: f64) -> String {
    if n.abs() < 0.5 {
        "—".into()
    } else if n > 0.0 {
        format!("+{}", whole(n))
    } else {
        whole(n)
    }
}

pub(crate) fn percent(after: f64, before: f64) -> String {
    if before == 0.0 || (after - before).abs() < 0.5 {
        String::new()
    } else {
        format!(" ({:+.1}%)", (after / before - 1.0) * 100.0)
    }
}

pub(crate) fn number(v: &Value, key: &str) -> f64 {
    v[key].as_f64().unwrap_or(0.0)
}

pub(crate) fn text(v: &Value) -> &str {
    v.as_str().unwrap_or_default()
}

pub(crate) fn list(v: &Value) -> impl Iterator<Item = &Value> {
    v.as_array().into_iter().flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_are_grouped_and_signed() {
        assert_eq!(whole(1234567.4), "1,234,567");
        assert_eq!((signed(-1510.0), signed(0.2), signed(12.0)), ("-1,510".into(), "—".into(), "+12".into()));
        assert_eq!((percent(110.0, 100.0), percent(5.0, 0.0)), (" (+10.0%)".into(), String::new()));
    }
}
