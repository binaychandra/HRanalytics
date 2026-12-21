$(function() {
    // Default range: one month back up to today
    var start = moment().subtract(1, 'month');
    var end = moment();
    function cb(start, end) {
        $('#reportrange span').html(start.format('MMM D, YYYY') + ' - ' + end.format('MMM D, YYYY'));
        $('input[name="calendar_value"]').val(start.format('YYYY-MM-DD') + ':' + end.format('YYYY-MM-DD'));
    }
    // Set the value for the calendar_value input field
    $('#reportrange').daterangepicker({
        startDate: start,
        endDate: end,
        opens: 'center',
        ranges: {
        //    'Today': [moment(), moment()],
        //    'Yesterday': [moment().subtract(1, 'days'), moment().subtract(1, 'days')],
           'Last 7 Days': [moment().subtract(6, 'days'), moment()],
           'Last 1 Month': [moment().subtract(1, 'month'), moment()],
           'This Month': [moment().startOf('month'), moment().endOf('month')],
           'Last Month': [moment().subtract(1, 'month').startOf('month'), moment().subtract(1, 'month').endOf('month')],
           'This Quarter': [moment().startOf('quarter'), moment().endOf('quarter')],
           'Last Quarter': [moment().subtract(1, 'quarter').startOf('quarter'), moment().subtract(1, 'quarter').endOf('quarter')]
        }
    }, cb);
    cb(start, end);

    // At least one dataset must be ticked before the form is submitted
    $('#home-form').on('submit', function(e) {
        var anyChecked = $('.dataset-checkbox:checked').length > 0;
        $('#dataset-error').toggle(!anyChecked);
        if (!anyChecked) { e.preventDefault(); }
    });
});

function toggleFormElements() {
    var toggleSwitch = document.getElementById('toggleSwitch');
    var dropdowns = document.querySelectorAll('form select');
    var textbox = document.querySelector('form textarea');
    var submitButton = document.querySelector('form button[type="submit"]');

    if (toggleSwitch.checked) {
        for (var i = 0; i < dropdowns.length; i++) {
            dropdowns[i].disabled = true;
        }
        //reportrange.disabled = true;
        textbox.disabled = false;
        submitButton.disabled = false;
    } else {
        for (var i = 0; i < dropdowns.length; i++) {
            dropdowns[i].disabled = false;
        }
        //reportrange.disabled = false;
        textbox.disabled = true;
        submitButton.disabled = false;
    }
};