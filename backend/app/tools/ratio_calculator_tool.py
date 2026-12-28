
def calculate_financial_ratios(metrics: dict) -> dict:
    """
    Calculate financial ratios using extracted financial metrics.

    All calculations use the supplied reported values.
    Missing or zero denominators are handled safely.
    """

    def get_value(name):
        value = metrics.get(name)

        if value is None:
            return None

        try:
            return float(value)
        except (TypeError, ValueError):
            return None

    revenue = get_value("revenue")
    net_income = get_value("net_income")
    total_assets = get_value("total_assets")
    total_liabilities = get_value("total_liabilities")
    total_equity = get_value("total_equity")

    ratios = {}

    if revenue not in (None, 0) and net_income is not None:
        ratios["net_profit_margin"] = round(
            (net_income / revenue) * 100, 2
        )
    else:
        ratios["net_profit_margin"] = None

    if total_assets not in (None, 0) and net_income is not None:
        ratios["return_on_assets"] = round(
            (net_income / total_assets) * 100, 2
        )
    else:
        ratios["return_on_assets"] = None

    if total_equity not in (None, 0) and net_income is not None:
        ratios["return_on_equity"] = round(
            (net_income / total_equity) * 100, 2
        )
    else:
        ratios["return_on_equity"] = None

    if total_equity not in (None, 0) and total_liabilities is not None:
        ratios["debt_to_equity"] = round(
            total_liabilities / total_equity, 2
        )
    else:
        ratios["debt_to_equity"] = None

    return {
        "ratios": ratios,
        "note": (
            "Ratios are calculated from supplied reported figures. "
            "Debt-to-equity uses total liabilities as a proxy because "
            "detailed interest-bearing debt was not supplied."
        )
    }
