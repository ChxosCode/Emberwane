"""Run with python3 tools/visual/comets/test_photometry.py."""
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from photometry import summarize


def report(day, mag, observer='AAA', scope='E', method='I', flag=' '):
    return (f'2007  1 {day:<6}  {method}{mag:>5}{flag}'
            f'        {scope}                        {observer}')


class ReductionTest(unittest.TestCase):
    def reduce(self, *rows):
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'sample.html'
            path.write_text('\n'.join(rows), encoding='cp1252')
            window = (datetime(2007, 1, 21), datetime(2007, 1, 24), 3)
            return list(summarize(path, 'mcnaught', [window]))

    def test_signed_positive_contributes_to_median_and_time(self):
        # McNaught's January 21–23 group, with anonymous observer codes.
        rows = self.reduce(report('22.42', '0.0'), report('22.789', '+0.8', 'BBB'),
                           report('23.793', '1.0', 'BBB'))
        self.assertEqual(rows, [('mcnaught', datetime(2007, 1, 22, 18, 56, 9, 600000),
                                 0.8, None, 3, 2, 3, 'E', 'I')])

    def test_only_usable_estimates_count_and_repeat_reports_share_one_vote(self):
        rows = self.reduce(report('21.10', '-1.0'), report('21.30', '-2', scope='B', method='S'),
                           report('22.20', '+1', 'BBB'), report('22.39', '[5'),
                           report('22.40', '+2.5', flag=':'), report('22.55', ''),
                           report('23.52', '1.2', method='N'), report('23.56', '+-2'))
        self.assertEqual(rows, [('mcnaught', datetime(2007, 1, 21, 16, 48),
                                 -0.25, None, 3, 2, 2, 'BE', 'IS')])


if __name__ == '__main__':
    unittest.main()
