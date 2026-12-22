# The Trader Who Trusted the Model

*A parable from the AI for Finance Mastery series. All numbers are sample data. Companion to Main Book Chapter 10 and Workbook Lab 9.*

---

Marisol had the kind of backtest people framed. Twelve months of unseen data, a Sharpe of 1.6 (sample), a drawdown so gentle it looked embarrassed. Her colleagues asked for the code. She sent them the notebook with a smile that said *patience, apprentice*.

The system was elegant. It read the news with a fine-tuned language model, scored every headline from zero to one, and let a reinforcement learning agent decide how much to believe it. On the test window the agent appeared to see the future: it lightened up the day before bad headlines "became negative," and pressed bets the morning the mood turned.

A senior reviewer named Ada spent an afternoon with the pipeline. She did not run anything at first. She read.

At 11:04 she paused on a feature called `momentum_5d`. "Why does this shift backwards?" she asked. Marisol shrugged: a trick from a tutorial. Ada showed her the line — `pct_change(5).shift(-1)` — and what it meant: the feature quietly contained the *next five days* of price movement. The agent was not predicting the news. The news feature was remembering the future.

At 1:30 Ada found the second thing: the scaler had been fitted on the whole dataset, training and test together, so even the honest features carried a whisper of tomorrow's price level. At 2:15, the third: the model's hyperparameters had been chosen by trying twenty lookback windows *and keeping the best on the test window* — nineteen quiet dice rolls. And the transaction costs? Zero. The agent "traded" like a ghost.

"None of this was lying," Ada said kindly. "That is the problem. Backtests do not lie out loud. They shimmer."

They rebuilt it together in an afternoon, the honest way: scalers on train only, momentum looking only backwards, costs at a realistic tenth of a percent, the test window opened exactly once, every run recorded in a ledger — including the runs that got worse. The new result: a Sharpe of 0.7 (sample), drawdown modest, trades rare.

Marisol stared at the smaller number. "It feels like losing."

"It is the first number you can say out loud in a review," Ada said. "The mirage was beautiful because it was made of heat. This one is small because it is *real* — and real numbers can be improved. Heat cannot."

Marisol kept the framed version of nothing. Instead she pinned the checklist above her desk: *features look backwards; scalers fit on train; test opened once; costs never zero; every run in the ledger.* Five lines, no poetry.

Her next backtest was unremarkable. She was proud of that for the rest of her career.
