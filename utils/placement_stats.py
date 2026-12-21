"""CTC statistics shared by dashboards and placement reports."""

from decimal import Decimal
from statistics import median


def calculate_package_statistics(packages):

    packages = [
        Decimal(str(package))
        for package in packages
        if package is not None and package > 0
    ]

    if not packages:

        return {
            "highest_ctc": None,
            "lowest_ctc": None,
            "average_ctc": None,
            "median_ctc": None,
            "total_packages": 0
        }

    return {
        "highest_ctc": max(packages),
        "lowest_ctc": min(packages),

        "average_ctc": round(
            sum(packages) / len(packages), 2
        ),

        "median_ctc": round(
            median(packages), 2
        ),

        "total_packages": len(packages)
    }


def get_highest_packages(records):

    highest = {}

    for reg_no, ctc in records:

        if ctc is None or ctc <= 0:
            continue

        highest[reg_no] = max(
            highest.get(reg_no, ctc),
            ctc
        )

    return highest
